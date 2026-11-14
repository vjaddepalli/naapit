CREATE TABLE tailoring_orders (
    draft_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    customer VARCHAR(100) NOT NULL,
    garment VARCHAR(50) NOT NULL,
    bust DECIMAL(4,2) NOT NULL,
    waist DECIMAL(4,2) NOT NULL,
    shoulder DECIMAL(4,2) NOT NULL,
    length DECIMAL(4,2) NOT NULL,
    advance DECIMAL(9,2) NOT NULL,
    delivery_date DATE NOT NULL,
    INDEX deliveries_by_date (delivery_date, draft_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
