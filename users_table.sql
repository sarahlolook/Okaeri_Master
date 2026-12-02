CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  display_name VARCHAR(50) NOT NULL,
  password VARCHAR(255) NOT NULL,
  bday DATE NOT NULL,
  role ENUM('master','maid') NOT NULL,
  email VARCHAR(100),
  interests TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ถ้าสร้างตารางไปแล้วก่อนหน้านี้ (ไม่มี display_name) ให้รันบรรทัดนี้แทนการสร้างใหม่:
-- ALTER TABLE users ADD COLUMN display_name VARCHAR(50) NOT NULL DEFAULT '' AFTER username;
-- UPDATE users SET display_name = username WHERE display_name = '';
