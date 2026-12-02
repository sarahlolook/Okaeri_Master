-- ข้อ: เก็บข้อมูล comment และการกดใจ (heart) ของโพสต์ลง DB จริง
-- รันใน database okaeri_master (ต้องมีตาราง posts อยู่ก่อนแล้ว จาก posts_table.sql)

CREATE TABLE IF NOT EXISTS likes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  post_id INT NOT NULL,
  liker_key VARCHAR(64) NOT NULL,   -- "u<user_id>" ถ้า login จริง, หรือ guest id ถ้าเป็น guest
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_post_liker (post_id, liker_key),
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS comments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  post_id INT NOT NULL,
  user_id INT NULL,
  username VARCHAR(50) NOT NULL,
  content VARCHAR(500) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
