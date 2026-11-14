-- One atomic MySQL 8 ALTER. Existing fields and draft primary keys are untouched.
-- A missing legacy quote deliberately stays NULL; an advance does not imply a quote.
ALTER TABLE tailoring_orders
    ADD COLUMN order_number BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
    ADD COLUMN phone VARCHAR(25) NOT NULL DEFAULT '',
    ADD COLUMN notes VARCHAR(2000) NOT NULL DEFAULT '',
    ADD COLUMN transcript TEXT NULL,
    ADD COLUMN quoted_price DECIMAL(9,2) NULL,
    ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED',
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    ADD CONSTRAINT valid_order_status CHECK (status IN ('RECEIVED', 'IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED')),
    ADD CONSTRAINT valid_quote CHECK (quoted_price IS NULL OR quoted_price >= advance),
    ADD INDEX active_deliveries (status, delivery_date, order_number);
