CREATE TABLE shops (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL DEFAULT '',
    language VARCHAR(2) NOT NULL DEFAULT 'te',
    setup_complete BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(12) NOT NULL DEFAULT 'ACTIVE',
    next_order_number BIGINT NOT NULL DEFAULT 1,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CHECK (language IN ('te', 'en')),
    CHECK (status IN ('ACTIVE', 'SUSPENDED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE accounts (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL UNIQUE,
    password_hash VARCHAR(100) CHARACTER SET ascii NOT NULL,
    role VARCHAR(10) NOT NULL,
    shop_id BIGINT NULL UNIQUE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY (shop_id) REFERENCES shops(id),
    CHECK ((role = 'OWNER' AND shop_id IS NOT NULL) OR (role = 'ADMIN' AND shop_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE tailoring_orders
    ADD COLUMN shop_id BIGINT NULL,
    ADD COLUMN shop_order_number BIGINT NULL,
    ADD COLUMN paid_total DECIMAL(9,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT order_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
    ADD UNIQUE KEY shop_draft (shop_id, draft_id),
    ADD UNIQUE KEY shop_order_number_unique (shop_id, shop_order_number),
    ADD INDEX shop_queue (shop_id, status, delivery_date),
    ADD CONSTRAINT total_paid_valid CHECK (paid_total >= 0 AND (quoted_price IS NULL OR paid_total <= quoted_price));

UPDATE tailoring_orders SET paid_total = advance;

CREATE TABLE order_payments (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    shop_id BIGINT NULL,
    order_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    request_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    amount DECIMAL(9,2) NOT NULL,
    kind VARCHAR(20) NOT NULL,
    method VARCHAR(10) NOT NULL,
    note VARCHAR(500) NOT NULL DEFAULT '',
    recorded_at TIMESTAMP(6) NULL,
    UNIQUE KEY payment_retry (order_id, request_id),
    FOREIGN KEY (order_id) REFERENCES tailoring_orders(draft_id),
    FOREIGN KEY (shop_id, order_id) REFERENCES tailoring_orders(shop_id, draft_id),
    CHECK (amount > 0),
    CHECK (kind IN ('ADVANCE', 'LEGACY_ADVANCE', 'PAYMENT')),
    CHECK (method IN ('CASH', 'UPI', 'OTHER', 'UNKNOWN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Do not invent payment dates or shops for historical rows.
INSERT INTO order_payments (order_id, request_id, amount, kind, method, note)
SELECT draft_id, CONCAT('legacy:', draft_id), advance, 'LEGACY_ADVANCE', 'UNKNOWN',
       'Migrated advance; original payment date and method unknown.'
FROM tailoring_orders WHERE advance > 0;
