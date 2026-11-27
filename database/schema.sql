-- MySQL 8.0+ / MariaDB 10.4+ (XAMPP). Run with npm run db:setup.
-- This file is additive: it never drops existing tables or existing data.
CREATE TABLE IF NOT EXISTS departments (
  code VARCHAR(20) PRIMARY KEY,
  name VARCHAR(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO departments (code,name) VALUES
('CSE','Computer Science and Engineering'),('AIDS','AI & Data Science'),
('AIML','Artificial Intelligence and Machine Learning'),('IT','Information Technology'),
('CYBER','Cyber Security'),('ECE','Electronics and Communication Engineering'),
('EEE','Electrical and Electronics Engineering'),('MECH','Mechanical Engineering'),
('CIVIL','Civil Engineering'),('BME','Biomedical Engineering');

-- One shared identity table keeps authentication and password recovery consistent.
-- Nullable generated unique keys enforce one administrator and one HOD per department.
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role ENUM('student','advisor','hod','admin') NOT NULL,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(60) NULL UNIQUE,
  register_number VARCHAR(30) NULL UNIQUE,
  department VARCHAR(20) NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  phone VARCHAR(20) NULL UNIQUE,
  parent_phone VARCHAR(20) NULL,
  native_address VARCHAR(600) NULL,
  date_of_birth DATE NULL,
  study_year TINYINT UNSIGNED NULL,
  advisor_id BIGINT UNSIGNED NULL,
  password_hash VARCHAR(100) NOT NULL,
  profile_image MEDIUMBLOB NULL,
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  token_version INT UNSIGNED NOT NULL DEFAULT 0,
  admin_slot TINYINT GENERATED ALWAYS AS (CASE WHEN role='admin' THEN 1 ELSE NULL END) STORED,
  hod_department VARCHAR(20) GENERATED ALWAYS AS (CASE WHEN role='hod' THEN department ELSE NULL END) STORED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY only_one_admin (admin_slot),
  UNIQUE KEY one_hod_per_department (hod_department),
  KEY role_department (role,department),
  CONSTRAINT users_department_fk FOREIGN KEY (department) REFERENCES departments(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS otp_challenges (
  id CHAR(36) PRIMARY KEY,
  purpose ENUM('registration','login','reset') NOT NULL,
  role ENUM('student','advisor','hod','admin') NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  token_version INT UNSIGNED NULL,
  identifier_hash CHAR(64) NOT NULL,
  payload TEXT NULL,
  email_hash CHAR(64) NOT NULL,
  mobile_hash CHAR(64) NULL,
  attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  resend_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME(3) NOT NULL,
  resend_at DATETIME(3) NOT NULL,
  consumed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY otp_identity_time (identifier_hash,created_at),
  KEY otp_expiry (expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(36) PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  token_version INT UNSIGNED NOT NULL,
  csrf_token CHAR(64) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY session_expiry (expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS leaves (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  department VARCHAR(20) NOT NULL,
  assigned_hod_id BIGINT UNSIGNED NOT NULL,
  assigned_advisor_id BIGINT UNSIGNED NOT NULL,
  reason VARCHAR(160) NOT NULL,
  description VARCHAR(2000) NOT NULL DEFAULT '',
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  number_of_days SMALLINT UNSIGNED NOT NULL,
  status ENUM('PENDING','ADVISOR_APPROVED','ADVISOR_REJECTED','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY student_dates (student_id,from_date,to_date),
  KEY department_status (department,status),
  KEY hod_status (assigned_hod_id,status),
  FOREIGN KEY (student_id) REFERENCES users(id),
  FOREIGN KEY (assigned_hod_id) REFERENCES users(id),
  FOREIGN KEY (assigned_advisor_id) REFERENCES users(id),
  FOREIGN KEY (department) REFERENCES departments(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hod_actions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  leave_id BIGINT UNSIGNED NOT NULL UNIQUE,
  hod_id BIGINT UNSIGNED NOT NULL,
  hod_name VARCHAR(100) NOT NULL,
  decision ENUM('APPROVED','REJECTED') NOT NULL,
  remarks VARCHAR(1500) NOT NULL,
  action_date DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (leave_id) REFERENCES leaves(id),
  FOREIGN KEY (hod_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS advisor_actions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  leave_id BIGINT UNSIGNED NOT NULL UNIQUE,
  advisor_id BIGINT UNSIGNED NOT NULL,
  advisor_name VARCHAR(100) NOT NULL,
  decision ENUM('APPROVED','REJECTED') NOT NULL,
  remarks VARCHAR(1500) NOT NULL,
  action_date DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (leave_id) REFERENCES leaves(id),
  FOREIGN KEY (advisor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  leave_id BIGINT UNSIGNED NULL,
  message VARCHAR(600) NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY unread_notifications (user_id,is_read,created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (leave_id) REFERENCES leaves(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_id BIGINT UNSIGNED NULL,
  event VARCHAR(60) NOT NULL,
  leave_id BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (leave_id) REFERENCES leaves(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS certificate_counters (
  certificate_day CHAR(8) PRIMARY KEY,
  last_number BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS leave_certificates (
  leave_id BIGINT UNSIGNED PRIMARY KEY,
  certificate_day CHAR(8) NOT NULL,
  daily_number BIGINT UNSIGNED NOT NULL,
  certificate_number VARCHAR(40) NOT NULL UNIQUE,
  UNIQUE KEY certificate_daily (certificate_day,daily_number),
  FOREIGN KEY (leave_id) REFERENCES leaves(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS portal_version (version INT PRIMARY KEY);
INSERT IGNORE INTO portal_version VALUES(2);
-- MySQL 8.0+ / MariaDB 10.4+ (XAMPP). Run with npm run db:setup.
-- This file is additive: it never drops existing tables or existing data.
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
