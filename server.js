// Okaeri Master! - Live Chat server (Express + Socket.IO)
// วิธีรัน: ใส่ DATABASE_URL ในไฟล์ .env แล้ว npm install และ npm start
// เปิด http://localhost:3000 (หน้าแรก index.html: สมัคร / ล็อกอิน)

const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
require("dotenv").config(); // อ่านค่าจากไฟล์ .env (DATABASE_URL)
const { Pool } = require("pg");
const bcrypt = require("bcrypt");
const session = require("express-session");
const multer = require("multer");
const fs = require("fs");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// ----- Supabase (PostgreSQL) -----
// ใส่ connection string ของ Supabase ไว้ในไฟล์ .env ชื่อ DATABASE_URL (ดูตัวอย่างใน .env.example)
if (!process.env.DATABASE_URL) {
    console.error("ยังไม่ได้ตั้งค่า DATABASE_URL ในไฟล์ .env (ดูวิธีใน .env.example)");
    process.exit(1);
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000 // ต่อไม่ติดภายใน 15 วิ ให้ขึ้น error แทนการค้างเงียบ
});

// ตัวช่วยให้โค้ดเดิมที่เขียนแบบ MySQL ใช้ต่อได้:
// - แปลง ? เป็น $1, $2, ... ตามแบบ PostgreSQL
// - คืนค่าเป็น [rows] เหมือนเดิม
// - INSERT จะคืน [{ insertId }] เหมือนเดิม
const db = {
    async query(sql, params = []) {
        let n = 0;
        let text = sql.replace(/\?/g, () => "$" + (++n));
        const isInsert = /^\s*INSERT\s/i.test(text);
        if (isInsert && !/RETURNING/i.test(text)) text += " RETURNING id";
        const result = await pool.query(text, params);
        if (isInsert) {
            return [{ insertId: result.rows[0] && result.rows[0].id, affectedRows: result.rowCount }];
        }
        return [result.rows];
    }
};

// ----- สร้างตารางให้อัตโนมัติตอนเปิด server (ไม่ต้องรัน SQL เอง) -----
// ใช้ IF NOT EXISTS ทั้งหมด: รันซ้ำกี่รอบก็ได้ ข้อมูลเดิมไม่หาย
async function initDatabase() {
    const statements = [
        `CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            username VARCHAR(50) NOT NULL UNIQUE,
            display_name VARCHAR(50) NOT NULL DEFAULT '',
            password VARCHAR(255) NOT NULL,
            bday DATE NOT NULL,
            role VARCHAR(10) NOT NULL CHECK (role IN ('master', 'maid')),
            email VARCHAR(100),
            interests TEXT NULL,
            created_at TIMESTAMPTZ DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS posts (
            id SERIAL PRIMARY KEY,
            user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
            username VARCHAR(50) NOT NULL,
            topic VARCHAR(200) NOT NULL,
            content TEXT NOT NULL,
            image VARCHAR(255),
            created_at TIMESTAMPTZ DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS likes (
            id SERIAL PRIMARY KEY,
            post_id INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
            liker_key VARCHAR(64) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT now(),
            UNIQUE (post_id, liker_key)
        )`,
        `CREATE TABLE IF NOT EXISTS comments (
            id SERIAL PRIMARY KEY,
            post_id INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
            user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
            username VARCHAR(50) NOT NULL,
            content VARCHAR(500) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT now()
        )`,
        // ประวัติของขวัญในแชท (ใช้ key แบบเดียวกับ likes: "u_<id>" = บัญชีจริง, "g_<id>" = guest)
        `CREATE TABLE IF NOT EXISTS gifts (
            id SERIAL PRIMARY KEY,
            sender_key VARCHAR(64) NOT NULL,
            receiver_key VARCHAR(64) NOT NULL,
            gift_id INT NOT NULL,
            created_at TIMESTAMPTZ DEFAULT now()
        )`,
        // คอลัมน์ Drinks ที่เลือกใน Edit Profile (เก็บเป็น JSON เช่น ["cup1","cup3"])
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS fav_cup TEXT NULL`
    ];
    for (const sql of statements) {
        await pool.query(sql);
    }

    // เปิด RLS (ล็อกตาราง) กันคนนอกอ่าน/แก้ข้อมูลผ่าน Data API ของ Supabase โดยตรง
    // server นี้ต่อด้วยบัญชี postgres ซึ่งข้าม RLS ได้ เว็บจึงทำงานเหมือนเดิม
    for (const table of ["users", "posts", "likes", "comments", "gifts"]) {
        await pool.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
    }
}

// ----- โฟลเดอร์เก็บรูปโพสต์ -----
const uploadDir = path.join(__dirname, "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, uploadDir),
        filename: (req, file, cb) => {
            const ext = path.extname(file.originalname) || "";
            cb(null, "post_" + Date.now() + "_" + Math.round(Math.random() * 1e9) + ext);
        }
    }),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (req, file, cb) => {
        cb(null, file.mimetype.startsWith("image/"));
    }
});

// ----- middleware -----
app.use(express.json());
app.use(express.static(path.join(__dirname)));
app.use("/uploads", express.static(uploadDir));
const sessionMiddleware = session({
    secret: "okaeri-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 } // 1 วัน
});
app.use(sessionMiddleware);
io.engine.use(sessionMiddleware); // ให้ Socket.IO รู้ว่าใครล็อกอินอยู่ (socket.request.session)

// ----- API: สมัครสมาชิก -----
app.post("/api/register", async (req, res) => {
    try {
        const { username, password, bday, role, email } = req.body;
        if (!username || !password || !bday || !role) {
            return res.status(400).json({ error: "กรอกข้อมูลให้ครบ" });
        }
        const [exist] = await db.query("SELECT id FROM users WHERE username = ?", [username]);
        if (exist.length > 0) {
            return res.status(409).json({ error: "มีชื่อผู้ใช้นี้แล้ว" });
        }
        const hash = await bcrypt.hash(password, 10);
        // ตอนสมัคร: display_name (ชื่อที่โชว์) = username ไปก่อน แก้ทีหลังได้ที่ Edit Profile
        await db.query(
            "INSERT INTO users (username, display_name, password, bday, role, email) VALUES (?, ?, ?, ?, ?, ?)",
            [username, username, hash, bday, role, email || null]
        );
        res.json({ ok: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: ล็อกอิน -----
// Drinks ที่เลือกได้ (ตรงกับ value ของ checkbox ใน editprofile.html)
const CUP_VALUES = ["cup1", "cup2", "cup3"];
function parseCups(raw) {
    let list = [];
    try { list = Array.isArray(raw) ? raw : JSON.parse(raw || "[]"); } catch (e) { list = []; }
    return list.map(String).filter(c => CUP_VALUES.includes(c)).slice(0, 3);
}

app.post("/api/login", async (req, res) => {
    try {
        const { username, password } = req.body;
        const [rows] = await db.query("SELECT * FROM users WHERE username = ?", [username]);
        if (rows.length === 0) {
            return res.status(401).json({ error: "ไม่พบผู้ใช้นี้" });
        }
        const user = rows[0];
        const match = await bcrypt.compare(password, user.password);
        if (!match) {
            return res.status(401).json({ error: "รหัสผ่านไม่ถูกต้อง" });
        }
        // username = ไว้ล็อกอิน (แก้ไม่ได้), display_name = ชื่อที่โชว์ในแอป (แก้ได้ที่ Edit Profile)
        req.session.user = {
            id: user.id,
            username: user.username,
            display_name: user.display_name || user.username,
            role: user.role,
            favCup: parseCups(user.fav_cup)
        };
        res.json({ ok: true, user: req.session.user });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: ล็อกอินแบบ guest (ไม่ต้องใช้ DB, สำหรับทดสอบ/dev) -----
app.post("/api/guest", (req, res) => {
    const guestId = "guest_" + Date.now();
    const guestDisplayName = "Guest-" + String(Date.now()).slice(-4);
    req.session.user = {
        id: guestId,
        username: guestId,
        display_name: guestDisplayName,
        role: "master",
        guest: true
    };
    res.json({ ok: true, user: req.session.user });
});

// ----- API: แก้ชื่อที่โชว์ในแอป (Edit Profile -> Confirm) -----
app.post("/api/profile", async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });

    const display_name = String((req.body && req.body.display_name) || "").trim();
    if (!display_name) return res.status(400).json({ error: "กรุณากรอกชื่อ" });

    let role = String((req.body && req.body.role) || req.session.user.role || "master").toLowerCase();
    if (role !== "master" && role !== "maid") return res.status(400).json({ error: "Role ไม่ถูกต้อง" });

    const favCup = parseCups(req.body && req.body.favCup);

    try {
        if (!req.session.user.guest) {
            await db.query(
                "UPDATE users SET display_name = ?, role = ?, fav_cup = ? WHERE id = ?",
                [display_name, role, JSON.stringify(favCup), req.session.user.id]
            );
        }

        req.session.user.display_name = display_name;
        req.session.user.role = role;
        req.session.user.favCup = favCup;

        res.json({ ok: true, user: req.session.user });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: สลับ Role (ปุ่ม Master/Maid บน navbar) -----
app.post("/api/role", async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });

    const role = String((req.body && req.body.role) || "").toLowerCase();
    if (role !== "master" && role !== "maid") return res.status(400).json({ error: "Role ไม่ถูกต้อง" });

    try {
        if (!req.session.user.guest) {
            await db.query("UPDATE users SET role = ? WHERE id = ?", [role, req.session.user.id]);
        }
        req.session.user.role = role;
        res.json({ ok: true, role });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: Interests ของบัญชี (เก็บเป็น JSON ในคอลัมน์ users.interests) -----
app.get("/api/interests", async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });
    const me = req.session.user;
    if (me.guest) return res.json(me.interests || []);

    try {
        const [rows] = await db.query("SELECT interests FROM users WHERE id = ?", [me.id]);
        let list = [];
        try { list = JSON.parse((rows[0] && rows[0].interests) || "[]"); } catch (e) { list = []; }
        res.json(Array.isArray(list) ? list : []);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

app.post("/api/interests", async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });
    const me = req.session.user;

    const raw = Array.isArray(req.body && req.body.interests) ? req.body.interests : [];
    const list = [...new Set(raw.map(x => String(x).trim().slice(0, 30)).filter(Boolean))].slice(0, 30);

    try {
        if (me.guest) {
            me.interests = list; // guest เก็บแค่ใน session
        } else {
            await db.query("UPDATE users SET interests = ? WHERE id = ?", [JSON.stringify(list), me.id]);
        }
        res.json({ ok: true, interests: list });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: ดูสถานะล็อกอินปัจจุบัน -----
app.get("/api/me", (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });
    res.json(req.session.user);
});

// ----- API: ล็อกเอาท์ -----
app.post("/api/logout", (req, res) => {
    req.session.destroy(() => res.json({ ok: true }));
});

// ----- API: สร้างโพสต์ใหม่ (ข้อ 3) -----
app.post("/api/posts", upload.single("image"), async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });

    const topic = String((req.body && req.body.topic) || "").trim();
    const content = String((req.body && req.body.content) || "").trim();
    if (!topic || !content) {
        return res.status(400).json({ error: "กรอก Topic และ Description ให้ครบ" });
    }

    const image = req.file ? "/uploads/" + req.file.filename : null;
    const me = req.session.user;

    try {
        const [result] = await db.query(
            "INSERT INTO posts (user_id, username, topic, content, image) VALUES (?, ?, ?, ?, ?)",
            [me.guest ? null : me.id, me.display_name || me.username, topic, content, image]
        );
        res.json({ ok: true, id: result.insertId });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: รายการโพสต์ (ข้อ 4-5) -----
// /api/posts         -> โพสต์ของทุกคน เรียงใหม่สุดก่อน (Feed สาธารณะ)
// /api/posts?mine=1  -> เฉพาะโพสต์ของคนที่ login อยู่ (My Feed)
app.get("/api/posts", async (req, res) => {
    try {
        const likerKey = req.session.user ? likerKeyOf(req.session.user) : null;
        // likeCount = จำนวนไลก์ทั้งหมดของโพสต์, liked = คนที่ login อยู่กดไลก์โพสต์นี้ไปหรือยัง
        const selectWithLikes = `
            SELECT p.*,
                   COALESCE(u.display_name, p.username) AS username,
                   (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS "likeCount",
                   EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.liker_key = ?) AS liked
            FROM posts p
            LEFT JOIN users u ON u.id = p.user_id
        `;

        let rows;
        if (req.query.mine) {
            if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });
            const me = req.session.user;
            [rows] = await db.query(
                selectWithLikes + " WHERE p.user_id = ? OR (p.user_id IS NULL AND p.username = ?) ORDER BY p.created_at DESC",
                [likerKey, me.guest ? null : me.id, me.display_name || me.username]
            );
        } else {
            [rows] = await db.query(selectWithLikes + " ORDER BY p.created_at DESC", [likerKey]);
        }
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// liker_key: ตัวระบุคนกดใจ ใช้แยก user ที่ login จริงกับ guest (guest id ไม่ซ้ำกันต่อ session อยู่แล้ว)
function likerKeyOf(user) {
    return user.guest ? "g_" + user.id : "u_" + user.id;
}

// ----- API: โพสต์เดียว (สำหรับหน้า viewfeed) พร้อมจำนวนไลก์ + ฉันไลก์ไปหรือยัง -----
app.get("/api/posts/:id", async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT p.*, COALESCE(u.display_name, p.username) AS username FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?",
            [req.params.id]
        );
        if (rows.length === 0) return res.status(404).json({ error: "ไม่พบโพสต์นี้" });

        const post = rows[0];
        const [[{ likeCount }]] = await db.query(
            'SELECT COUNT(*)::int AS "likeCount" FROM likes WHERE post_id = ?', [post.id]
        );
        post.likeCount = likeCount;
        post.liked = req.session.user
            ? (await db.query("SELECT 1 FROM likes WHERE post_id = ? AND liker_key = ?",
                [post.id, likerKeyOf(req.session.user)]))[0].length > 0
            : false;

        res.json(post);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: แก้ไขโพสต์ (เฉพาะเจ้าของโพสต์) -----
app.put("/api/posts/:id", upload.single("image"), async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });

    const topic = String((req.body && req.body.topic) || "").trim();
    const content = String((req.body && req.body.content) || "").trim();
    if (!topic || !content) {
        return res.status(400).json({ error: "กรอก Topic และ Description ให้ครบ" });
    }

    const me = req.session.user;
    try {
        const [rows] = await db.query("SELECT * FROM posts WHERE id = ?", [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ error: "ไม่พบโพสต์นี้" });

        const post = rows[0];
        const isOwner = me.guest
            ? (post.user_id === null && post.username === (me.display_name || me.username))
            : post.user_id === me.id;
        if (!isOwner) return res.status(403).json({ error: "แก้ได้เฉพาะโพสต์ของตัวเอง" });

        const image = req.file ? "/uploads/" + req.file.filename : post.image; // ไม่เลือกรูปใหม่ = ใช้รูปเดิม
        await db.query(
            "UPDATE posts SET topic = ?, content = ?, image = ? WHERE id = ?",
            [topic, content, image, post.id]
        );
        res.json({ ok: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: ลบโพสต์ (เฉพาะเจ้าของโพสต์) -----
// likes กับ comments ของโพสต์นี้จะถูกลบตามอัตโนมัติ (ON DELETE CASCADE ใน DB)
app.delete("/api/posts/:id", async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });

    const me = req.session.user;
    try {
        const [rows] = await db.query("SELECT * FROM posts WHERE id = ?", [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ error: "ไม่พบโพสต์นี้" });

        const post = rows[0];
        const isOwner = me.guest
            ? (post.user_id === null && post.username === (me.display_name || me.username))
            : post.user_id === me.id;
        if (!isOwner) return res.status(403).json({ error: "ลบได้เฉพาะโพสต์ของตัวเอง" });

        await db.query("DELETE FROM posts WHERE id = ?", [post.id]);

        // ลบไฟล์รูปของโพสต์ในโฟลเดอร์ uploads ด้วย (ถ้ามี)
        if (post.image && post.image.startsWith("/uploads/")) {
            fs.unlink(path.join(uploadDir, path.basename(post.image)), () => {});
        }

        res.json({ ok: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: กด/ยกเลิกกดใจ (heart) -----
app.post("/api/posts/:id/like", async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });

    const postId = req.params.id;
    const likerKey = likerKeyOf(req.session.user);

    try {
        const [existing] = await db.query(
            "SELECT id FROM likes WHERE post_id = ? AND liker_key = ?", [postId, likerKey]
        );

        if (existing.length > 0) {
            await db.query("DELETE FROM likes WHERE post_id = ? AND liker_key = ?", [postId, likerKey]);
        } else {
            await db.query("INSERT INTO likes (post_id, liker_key) VALUES (?, ?)", [postId, likerKey]);
        }

        const [[{ likeCount }]] = await db.query(
            'SELECT COUNT(*)::int AS "likeCount" FROM likes WHERE post_id = ?', [postId]
        );
        res.json({ ok: true, liked: existing.length === 0, likeCount });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- API: comment ของโพสต์ -----
app.get("/api/posts/:id/comments", async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT c.*, COALESCE(u.display_name, c.username) AS username FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.post_id = ? ORDER BY c.created_at ASC", [req.params.id]
        );
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

app.post("/api/posts/:id/comments", async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });

    const content = String((req.body && req.body.content) || "").trim().slice(0, 500);
    if (!content) return res.status(400).json({ error: "กรุณาพิมพ์ comment" });

    const me = req.session.user;

    try {
        const [result] = await db.query(
            "INSERT INTO comments (post_id, user_id, username, content) VALUES (?, ?, ?, ?)",
            [req.params.id, me.guest ? null : me.id, me.display_name || me.username, content]
        );
        const [rows] = await db.query("SELECT * FROM comments WHERE id = ?", [result.insertId]);
        res.json({ ok: true, comment: rows[0] });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// ----- ประวัติของขวัญ -----
// สรุปยอด: { given: { "1": 3 }, received: { "2": 1 } } (key = gift id)
async function getGiftSummary(key) {
    const summary = { given: {}, received: {} };
    if (!key) return summary;
    const [given] = await db.query(
        "SELECT gift_id, COUNT(*) AS n FROM gifts WHERE sender_key = ? GROUP BY gift_id", [key]);
    const [received] = await db.query(
        "SELECT gift_id, COUNT(*) AS n FROM gifts WHERE receiver_key = ? GROUP BY gift_id", [key]);
    given.forEach(r => { summary.given[r.gift_id] = Number(r.n); });
    received.forEach(r => { summary.received[r.gift_id] = Number(r.n); });
    return summary;
}

function socketUserKey(sock) {
    const user = sock && sock.request.session && sock.request.session.user;
    return user ? likerKeyOf(user) : null;
}

// API: ประวัติของขวัญของบัญชีที่ล็อกอินอยู่ (หน้า Profile)
app.get("/api/gifts", async (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });
    try {
        res.json(await getGiftSummary(likerKeyOf(req.session.user)));
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
});

// คิวรอจับคู่ แยกตามโรล
const waiting = { Master: [], Maid: [] };

// ข้อมูลของแต่ละคนที่ต่ออยู่: socket.id -> { name, role, avatar, roomId, partnerId }
const users = {};

function oppositeRole(role) {
    return role === "Master" ? "Maid" : "Master";
}

function removeFromQueue(socketId) {
    for (const role of Object.keys(waiting)) {
        waiting[role] = waiting[role].filter(id => id !== socketId);
    }
}

// ข้อมูลโปรไฟล์ที่ส่งให้อีกฝ่ายดู (ไม่ส่ง socket id)
function publicProfile(user) {
    return { name: user.name, role: user.role, avatar: user.avatar, favCup: user.favCup, interests: user.interests, gifts: user.gifts };
}

// ออกจากห้องและแจ้งอีกฝ่าย
function leaveRoom(socket) {
    const me = users[socket.id];
    if (!me || !me.roomId) return;

    const partner = users[me.partnerId];
    socket.leave(me.roomId);

    if (partner) {
        io.to(me.partnerId).emit("partner_left", { name: me.name });
        const partnerSocket = io.sockets.sockets.get(me.partnerId);
        if (partnerSocket) partnerSocket.leave(me.roomId);
        partner.roomId = null;
        partner.partnerId = null;
    }

    me.roomId = null;
    me.partnerId = null;
}

io.on("connection", socket => {
    socket.emit("your_id", socket.id);

    // ผู้ใช้กดเริ่มหาคู่สนทนา
    socket.on("find_partner", async data => {
        // ประวัติของขวัญของคนนี้ ไว้ให้อีกฝ่ายเห็นในโปรไฟล์
        let gifts = { given: {}, received: {} };
        try { gifts = await getGiftSummary(socketUserKey(socket)); } catch (e) { console.error(e); }

        const role = data && data.role === "Maid" ? "Maid" : "Master";
        const name = String((data && data.name) || "Guest").slice(0, 30);
        const avatar = role === "Maid" ? "../images/maid.png" : "../images/master.png";
        const favCup = parseCups(data && data.favCup);
        const interests = (Array.isArray(data && data.interests) ? data.interests : [])
            .map(i => String(i).slice(0, 30))
            .slice(0, 20);

        leaveRoom(socket);
        removeFromQueue(socket.id);
        users[socket.id] = { name, role, avatar, favCup, interests, gifts, roomId: null, partnerId: null };

        // มีคนโรลตรงข้ามรออยู่ไหม
        const queue = waiting[oppositeRole(role)];
        const partnerId = queue.shift();

        if (partnerId && users[partnerId]) {
            const roomId = "room_" + partnerId + "_" + socket.id;
            const me = users[socket.id];
            const partner = users[partnerId];

            socket.join(roomId);
            io.sockets.sockets.get(partnerId).join(roomId);

            me.roomId = roomId;
            me.partnerId = partnerId;
            partner.roomId = roomId;
            partner.partnerId = socket.id;

            // ส่งโปรไฟล์ของอีกฝ่ายให้ทั้งสองคน
            socket.emit("matched", publicProfile(partner));
            io.to(partnerId).emit("matched", publicProfile(me));
        } else {
            waiting[role].push(socket.id);
            socket.emit("waiting", { lookingFor: oppositeRole(role) });
        }
    });

    // ส่งข้อความ
    socket.on("chat_message", text => {
        const me = users[socket.id];
        if (!me || !me.roomId) return;

        const message = String(text || "").trim().slice(0, 500);
        if (!message) return;

        io.to(me.roomId).emit("chat_message", {
            from: socket.id,
            name: me.name,
            text: message,
            time: new Date().toISOString()
        });
    });

    // ส่งสติกเกอร์ (ส่งแค่ id ฝั่งหน้าเว็บจะหารูปเอง)
    socket.on("sticker", stickerId => {
        const me = users[socket.id];
        if (!me || !me.roomId) return;

        io.to(me.roomId).emit("sticker", {
            from: socket.id,
            name: me.name,
            stickerId: Number(stickerId),
            time: new Date().toISOString()
        });
    });

    // เปียโน: ส่งโน้ตที่กดไปให้อีกฝ่ายในห้องได้ยินด้วย (index 0-12 ตาม notes ใน piano.js)
    socket.on("piano_note", index => {
        const me = users[socket.id];
        const i = Number(index);
        if (!me || !me.roomId || !Number.isInteger(i) || i < 0 || i > 12) return;

        socket.to(me.roomId).emit("piano_note", { index: i, name: me.name });
    });

    // Serve: ส่งของขวัญ (ชา ดอกไม้ เค้ก) ให้อีกฝ่าย ส่งแค่ id ฝั่งหน้าเว็บหารูปเองจาก gifts ใน serve_tea.js
    socket.on("gift", giftId => {
        const me = users[socket.id];
        const id = Number(giftId);
        if (!me || !me.roomId || !Number.isInteger(id) || id < 1 || id > 50) return;

        socket.to(me.roomId).emit("gift", { giftId: id, name: me.name, time: new Date().toISOString() });

        // บันทึกประวัติลง DB + อัปเดตยอดในโปรไฟล์ที่ทั้งสองฝั่งเห็นอยู่
        const partnerSocket = io.sockets.sockets.get(me.partnerId);
        const partner = users[me.partnerId];
        const senderKey = socketUserKey(socket);
        const receiverKey = socketUserKey(partnerSocket);
        if (senderKey && receiverKey) {
            db.query("INSERT INTO gifts (sender_key, receiver_key, gift_id) VALUES (?, ?, ?)",
                [senderKey, receiverKey, id]).catch(err => console.error(err));
        }
        me.gifts.given[id] = (me.gifts.given[id] || 0) + 1;
        if (partner) {
            partner.gifts.received[id] = (partner.gifts.received[id] || 0) + 1;
            socket.emit("partner_update", publicProfile(partner));        // คนส่งเห็นยอดได้รับของอีกฝ่ายเพิ่ม
            io.to(me.partnerId).emit("partner_update", publicProfile(me)); // คนรับเห็นยอดให้ของอีกฝ่ายเพิ่ม
        }
    });

    // กดออกจากบทสนทนา
    socket.on("leave_chat", () => {
        leaveRoom(socket);
        removeFromQueue(socket.id);
    });

    // ปิดแท็บ / เปลี่ยนหน้า / เน็ตหลุด
    socket.on("disconnect", () => {
        leaveRoom(socket);
        removeFromQueue(socket.id);
        delete users[socket.id];
    });
});

// เตรียม DB ให้เสร็จก่อน แล้วค่อยเปิด server
console.log("กำลังเชื่อมต่อ Supabase...");
initDatabase()
    .then(() => {
        console.log("เชื่อมต่อ Supabase สำเร็จ ตารางพร้อมใช้งาน");
        server.listen(PORT, () => {
            console.log(`Okaeri Master! running at http://localhost:${PORT}/`);
        });
    })
    .catch(err => {
        console.error("เชื่อมต่อ/สร้าง database ไม่สำเร็จ:", err.message);
        console.error("-> เช็ค DATABASE_URL ในไฟล์ .env (รหัสผ่านถูกไหม, ใช้ลิงก์แบบ Session pooler)");
        process.exit(1);
    });
