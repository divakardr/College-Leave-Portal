CREATE TABLE IF NOT EXISTS od_requests (
  leave_id BIGINT UNSIGNED PRIMARY KEY,
  organisation VARCHAR(160) NOT NULL,
  confirmed_at DATETIME(3) NOT NULL,
  offer_data MEDIUMBLOB NOT NULL,
  offer_mime VARCHAR(40) NOT NULL,
  permission_data MEDIUMBLOB NOT NULL,
  permission_mime VARCHAR(40) NOT NULL,
  CONSTRAINT od_leave_fk FOREIGN KEY (leave_id) REFERENCES leaves(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
