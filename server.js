// =====================================================================
// server.js - หลังบ้านของ Okaeri Master!
// ทำหน้าที่ 4 อย่าง: 1) เสิร์ฟไฟล์หน้าเว็บ  2) REST API (บัญชี/โพสต์/ไลก์/คอมเมนต์/ของขวัญ)
//                   3) ต่อฐานข้อมูล Supabase  4) แชทสดด้วย Socket.IO
// ลำดับในไฟล์: ตั้งค่า -> Database -> Session -> รูปโพสต์ -> middleware -> ตัวช่วย
//             -> API บัญชี -> API โพสต์ -> ของขวัญ -> แชทสด -> เริ่ม server
// =====================================================================

// Okaeri Master! - server (Express + Socket.IO + Supabase)
// วิธีรัน: ใส่ค่าในไฟล์ .env (ดูตัวอย่างใน .env.example) แล้ว npm install และ npm start
// เปิด http://localhost:3000 (หน้าแรก index.html: สมัคร / ล็อกอิน)

// ---------- โหลด library ที่ใช้ ----------
// dotenv  : อ่านค่าลับจากไฟล์ .env มาไว้ใน process.env
require("dotenv").config();
// express : สร้างเว็บเซิร์ฟเวอร์ + API
const express = require("express");
// http    : สร้าง server ที่ใช้ร่วมกันระหว่าง express และ Socket.IO
const http = require("http");
// path/fs : จัดการ path และไฟล์ในเครื่อง (ใช้กับรูปในโฟลเดอร์ uploads)
const path = require("path");
const fs = require("fs");
// socket.io : แชทสดแบบ real-time (WebSocket)
const { Server } = require("socket.io");
// pg      : ต่อฐานข้อมูล PostgreSQL ของ Supabase
const { Pool } = require("pg");
// bcrypt  : เข้ารหัส (hash) รหัสผ่านก่อนเก็บลง DB
const bcrypt = require("bcrypt");
// express-session : จำว่าใครล็อกอินอยู่ (ผ่าน cookie)
const session = require("express-session");
// multer  : รับไฟล์รูปที่อัปโหลดมาจากฟอร์ม
const multer = require("multer");

// ---------- ค่าตั้งค่าจาก .env ----------
// DATABASE_URL = ลิงก์ต่อ DB, SUPABASE_SECRET_KEY = กุญแจเข้า Storage, SESSION_SECRET = กุญแจเซ็น cookie
const { DATABASE_URL, SUPABASE_SECRET_KEY, SESSION_SECRET } = process.env;
// ใช้แค่ https://xxxx.supabase.co (ตัด /rest/v1 หรือ path อื่นที่เผลอคัดลอกมาออก)
const SUPABASE_URL = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : "";
// พอร์ตที่เปิดเว็บ (Render จะกำหนด PORT ให้เอง, ในคอมใช้ 3000)
const PORT = process.env.PORT || 3000;
// ไม่มีลิงก์ DB -> หยุดโปรแกรมเลย พร้อมบอกวิธีแก้
if (!DATABASE_URL) {
    console.error("ยังไม่ได้ตั้งค่า DATABASE_URL ในไฟล์ .env (ดูวิธีใน .env.example)");
    process.exit(1);
}

// สร้าง app (express) แล้วเอาไปสร้าง http server
// จากนั้นผูก Socket.IO (io) เข้ากับ server ตัวเดียวกัน -> เว็บกับแชทใช้พอร์ตเดียวกัน
const app = express();
const server = http.createServer(app);
const io = new Server(server);

// ================= Database (Supabase PostgreSQL) =================
// pool = กลุ่มการเชื่อมต่อ DB ที่เปิดค้างไว้ใช้ซ้ำ (เร็วกว่าเปิดใหม่ทุกครั้ง)
// ssl: ต่อ Supabase ต้องใช้ SSL, ถ้าเป็น DB ในเครื่อง (localhost) ไม่ต้องใช้
const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL) ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000 // ต่อไม่ติดภายใน 15 วิ ให้ขึ้น error แทนการค้างเงียบ
});

// เขียน SQL ด้วย ? ได้ (แปลงเป็น $1, $2, ...) คืนค่า [rows] / ถ้าเป็น INSERT คืน [{ insertId }]
// db.query(sql, params): ตัวช่วยที่ทุก route ใช้คุยกับ DB
// - เขียน SQL ด้วย ? แทนค่า แล้วส่งค่าจริงใน params แยกกัน -> กัน SQL injection
// - PostgreSQL ใช้ $1, $2 จึงแปลง ? ให้อัตโนมัติ
const db = {
    async query(sql, params = []) {
        let n = 0;
        let text = sql.replace(/\?/g, () => "$" + (++n));
        const isInsert = /^\s*INSERT\s/i.test(text);
        // INSERT -> ขอ id ของแถวใหม่กลับมาด้วย (ใช้ต่อ เช่น หลังสร้างโพสต์/คอมเมนต์)
        if (isInsert) text += " RETURNING id";
        const { rows } = await pool.query(text, params);
        return isInsert ? [{ insertId: rows[0] && rows[0].id }] : [rows];
    }
};

// ตารางทั้งหมด: สร้างให้เองตอนเปิด server (IF NOT EXISTS = รันซ้ำได้ ข้อมูลเดิมไม่หาย)
// TABLES: โครงสร้างทุกตาราง (ชื่อตาราง -> คอลัมน์)
// initDatabase() ด้านล่างจะสร้างตารางให้เองตอนเปิด server
const TABLES = {
    // users: บัญชีผู้ใช้ (username ใช้ล็อกอิน, display_name คือชื่อที่โชว์, password เป็น hash)
    users: `id SERIAL PRIMARY KEY,
            username VARCHAR(50) NOT NULL UNIQUE,
            display_name VARCHAR(50) NOT NULL DEFAULT '',
            password VARCHAR(255) NOT NULL,
            bday DATE NOT NULL,
            role VARCHAR(10) NOT NULL CHECK (role IN ('master', 'maid')),
            email VARCHAR(100),
            interests TEXT NULL,          -- JSON เช่น ["Gaming","Music"]
            fav_cup TEXT NULL,            -- Drinks เป็น JSON เช่น ["cup1","cup3"]
            created_at TIMESTAMPTZ DEFAULT now()`,
    // posts: โพสต์ในฟีด (user_id ชี้ไปที่ users, ลบบัญชีแล้วโพสต์ยังอยู่ = SET NULL)
    posts: `id SERIAL PRIMARY KEY,
            user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
            username VARCHAR(50) NOT NULL,
            topic VARCHAR(200) NOT NULL,
            content TEXT NOT NULL,
            image VARCHAR(255),           -- ลิงก์รูป (Supabase Storage หรือ /uploads/...)
            created_at TIMESTAMPTZ DEFAULT now()`,
    // likes: การกดใจ 1 แถว = 1 ใจ, UNIQUE กันคนเดียวกดซ้ำโพสต์เดิม, ลบโพสต์แล้วใจหายตาม (CASCADE)
    likes: `id SERIAL PRIMARY KEY,
            post_id INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
            liker_key VARCHAR(64) NOT NULL, -- "u_<id>" = บัญชีจริง, "g_<id>" = guest
            created_at TIMESTAMPTZ DEFAULT now(),
            UNIQUE (post_id, liker_key)`,
    // comments: คอมเมนต์ใต้โพสต์ (ลบโพสต์แล้วคอมเมนต์หายตาม)
    comments: `id SERIAL PRIMARY KEY,
            post_id INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
            user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
            username VARCHAR(50) NOT NULL,
            content VARCHAR(500) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT now()`,
    // gifts: ประวัติส่งของขวัญในแชท 1 แถว = ส่ง 1 ครั้ง ใครส่ง (sender_key) ให้ใคร (receiver_key) ชิ้นไหน (gift_id)
    gifts: `id SERIAL PRIMARY KEY,
            sender_key VARCHAR(64) NOT NULL,   -- key แบบเดียวกับ likes
            receiver_key VARCHAR(64) NOT NULL,
            gift_id INT NOT NULL,
            created_at TIMESTAMPTZ DEFAULT now()`,
    // user_sessions: เก็บสถานะการล็อกอิน (ใช้กับ DbSessionStore ด้านล่าง)
    user_sessions: `sid VARCHAR(255) PRIMARY KEY, -- สถานะล็อกอิน (ไม่หายตอน server หลับ)
            sess JSON NOT NULL,
            expire TIMESTAMPTZ NOT NULL`
};

// เตรียม DB ตอนเปิด server: สร้างตารางที่ยังไม่มี + เปิด RLS + ล้าง session หมดอายุ + เตรียมที่เก็บรูป
async function initDatabase() {
    for (const [name, columns] of Object.entries(TABLES)) {
        await pool.query(`CREATE TABLE IF NOT EXISTS ${name} (${columns})`);
        // RLS = ล็อกตาราง กันคนนอกอ่านผ่าน Data API ของ Supabase (server ต่อด้วยบัญชี postgres จึงใช้ได้ปกติ)
        await pool.query(`ALTER TABLE ${name} ENABLE ROW LEVEL SECURITY`);
    }
    await pool.query("DELETE FROM user_sessions WHERE expire < now()"); // ล้างล็อกอินที่หมดอายุ
    await images.init();
}

// ================= Sessions: เก็บการล็อกอินไว้ใน DB =================
// ตัวช่วยแปลงผลของ Promise ให้เป็นแบบ callback (cb) ที่ express-session ต้องการ
const callback = cb => [() => cb && cb(), err => cb && cb(err)];
// ที่เก็บ session แบบของเราเอง: เก็บลงตาราง user_sessions แทน RAM
// ข้อดี: server รีสตาร์ท/หลับ ผู้ใช้ก็ยังล็อกอินอยู่
class DbSessionStore extends session.Store {
    // get: หาข้อมูลล็อกอินจากเลข session (sid) ที่ยังไม่หมดอายุ
    get(sid, cb) {
        pool.query("SELECT sess FROM user_sessions WHERE sid = $1 AND expire > now()", [sid])
            .then(r => cb(null, r.rows[0] ? r.rows[0].sess : null), cb);
    }
    // set: บันทึก/อัปเดตข้อมูลล็อกอิน (ON CONFLICT = มีแล้วให้อัปเดตแทนเพิ่มใหม่)
    set(sid, sess, cb) {
        const expire = new Date(Date.now() + (sess.cookie.maxAge || 86400000));
        pool.query(`INSERT INTO user_sessions (sid, sess, expire) VALUES ($1, $2, $3)
                    ON CONFLICT (sid) DO UPDATE SET sess = $2, expire = $3`, [sid, sess, expire])
            .then(...callback(cb));
    }
    // destroy: ลบ session ตอน logout
    destroy(sid, cb) {
        pool.query("DELETE FROM user_sessions WHERE sid = $1", [sid]).then(...callback(cb));
    }
}

// ================= รูปโพสต์ =================
// มี SUPABASE_URL + SUPABASE_SECRET_KEY ใน .env -> เก็บใน Supabase Storage (รูปไม่หาย)
// ไม่มี -> เก็บในโฟลเดอร์ uploads ในเครื่อง (ใช้ทดสอบในคอมตัวเอง)
// ชื่อ bucket (โฟลเดอร์) ใน Supabase Storage ที่เก็บรูปโพสต์
const BUCKET = "post-images";
const uploadDir = path.join(__dirname, "uploads");
// images: รวมทุกอย่างที่เกี่ยวกับรูปโพสต์ไว้ที่เดียว
// remote = true -> ใช้ Supabase Storage, false -> ใช้โฟลเดอร์ uploads ในเครื่อง
const images = {
    remote: Boolean(SUPABASE_URL && SUPABASE_SECRET_KEY),
    // api: ส่ง request ไป Storage API ของ Supabase พร้อมแนบกุญแจ
    api(p, options = {}) {
        const key = SUPABASE_SECRET_KEY;
        return fetch(`${SUPABASE_URL}/storage/v1/${p}`, {
            ...options,
            headers: { apikey: key, Authorization: `Bearer ${key}`, ...options.headers }
        });
    },
    // publicPrefix: ต้นลิงก์สาธารณะของรูป (ต่อด้วยชื่อไฟล์ = ลิงก์รูปเต็ม)
    publicPrefix() {
        return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;
    },
    // init: สร้าง bucket ครั้งแรก (ถ้ามีอยู่แล้วไม่ถือว่า error) / แบบในเครื่องสร้างโฟลเดอร์ uploads
    async init() {
        if (!this.remote) return fs.mkdirSync(uploadDir, { recursive: true });
        const res = await this.api("bucket", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true })
        });
        const text = res.ok ? "" : await res.text();
        if (!res.ok && !/exist|duplicate/i.test(text)) throw new Error("สร้างที่เก็บรูปใน Supabase ไม่สำเร็จ: " + text);
    },
    // save: บันทึกรูป แล้วคืนลิงก์รูปไปเก็บในคอลัมน์ posts.image (ตั้งชื่อไฟล์จากเวลา + เลขสุ่ม กันชื่อซ้ำ)
    async save(file) {
        if (!file) return null;
        const name = `post_${Date.now()}_${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`;
        if (!this.remote) {
            fs.writeFileSync(path.join(uploadDir, name), file.buffer);
            return "/uploads/" + name;
        }
        const res = await this.api(`object/${BUCKET}/${name}`, {
            method: "POST", headers: { "Content-Type": file.mimetype }, body: file.buffer
        });
        if (!res.ok) throw new Error("อัปโหลดรูปไม่สำเร็จ: " + await res.text());
        return this.publicPrefix() + name;
    },
    // remove: ลบรูปเก่าทิ้ง (ตอนลบโพสต์ หรือเปลี่ยนรูปใหม่)
    remove(url) {
        if (!url) return;
        if (url.startsWith("/uploads/")) return fs.unlink(path.join(uploadDir, path.basename(url)), () => {});
        if (this.remote && url.startsWith(this.publicPrefix())) {
            this.api(`object/${BUCKET}/${path.basename(url)}`, { method: "DELETE" }).catch(console.error);
        }
    }
};

// upload: ตั้งค่ารับไฟล์รูป
// - memoryStorage = เก็บไฟล์ไว้ใน RAM ชั่วคราว แล้วค่อยส่งต่อไป images.save
// - จำกัด 5MB และรับเฉพาะไฟล์รูป (image/...)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (req, file, cb) => cb(null, file.mimetype.startsWith("image/"))
});

// ================= middleware =================
// อ่าน body ที่เป็น JSON (จาก fetch ฝั่งหน้าเว็บ) ให้อยู่ใน req.body
app.use(express.json());
// เสิร์ฟไฟล์หน้าเว็บ (html, css, js, รูป) จากโฟลเดอร์โปรเจกต์
app.use(express.static(__dirname));
// เสิร์ฟรูปที่อัปโหลดเก็บในเครื่อง
app.use("/uploads", express.static(uploadDir));
// ตั้งค่า session: ล็อกอินแล้วเบราว์เซอร์ได้ cookie ไว้ยืนยันตัวตน อายุ 1 วัน
// saveUninitialized: false = ยังไม่ล็อกอินก็ไม่ต้องสร้าง session
const sessionMiddleware = session({
    store: new DbSessionStore(),
    secret: SESSION_SECRET || "okaeri-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 } // 1 วัน
});
app.use(sessionMiddleware);
// ใช้ session เดียวกันกับ Socket.IO -> ฝั่งแชทรู้ว่าแท็บนี้เป็นบัญชีไหน (ใช้ใน socketKey)
io.engine.use(sessionMiddleware); // ให้ Socket.IO รู้ว่าใครล็อกอินอยู่

// ================= ตัวช่วย =================
// ต้องล็อกอินก่อน
// auth: middleware ใส่หน้า route ที่ต้องล็อกอิน ยังไม่ล็อกอิน -> ตอบ 401
const auth = (req, res, next) =>
    req.session.user ? next() : res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });
// ครอบ route: ถ้าเกิด error ตอบ 500 แทนการค้าง
// route: ครอบฟังก์ชันของแต่ละ API
// - ส่ง me (ผู้ใช้ที่ล็อกอิน) เป็นพารามิเตอร์ตัวที่ 3 ให้
// - ถ้าเกิด error ตอบ 500 แทนการค้าง
const route = fn => async (req, res) => {
    try { await fn(req, res, req.session.user); } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
};
// nameOf: ชื่อที่ใช้โชว์ (display_name ถ้าไม่มีใช้ username)
const nameOf = user => user.display_name || user.username;
// dbIdOf: id ที่ใช้เก็บใน DB (guest ไม่มีบัญชีจริง -> null)
const dbIdOf = user => (user.guest ? null : user.id);             // guest ไม่มีบัญชีใน DB
// keyOf: รหัสประจำผู้ใช้ "u_<id>" (บัญชีจริง) / "g_<id>" (guest) ใช้ได้ทั้งสองแบบ
const keyOf = user => (user.guest ? "g_" : "u_") + user.id;       // ใช้ใน likes / gifts
// isOwner: เช็คว่าเป็นเจ้าของโพสต์ไหม (guest เทียบจากชื่อ เพราะไม่มี user_id)
const isOwner = (post, me) => me.guest
    ? post.user_id === null && post.username === nameOf(me)
    : post.user_id === me.id;
// likeCount: นับจำนวนใจของโพสต์
const likeCount = async postId =>
    (await db.query("SELECT COUNT(*)::int AS n FROM likes WHERE post_id = ?", [postId]))[0][0].n;

// Drinks ที่เลือกได้ (ตรงกับ value ของ checkbox ใน editprofile.html)
// parseCups: ทำความสะอาดค่า Drinks ที่ส่งมา
// รับได้ทั้ง array หรือ string JSON -> เก็บเฉพาะค่าที่อยู่ใน CUP_VALUES และไม่เกิน 3 อัน
const CUP_VALUES = ["cup1", "cup2", "cup3"];
function parseCups(raw) {
    let list = [];
    try { list = Array.isArray(raw) ? raw : JSON.parse(raw || "[]"); } catch (e) { list = []; }
    return list.map(String).filter(c => CUP_VALUES.includes(c)).slice(0, 3);
}

// ================= บัญชี =================
// POST /api/register: สมัครสมาชิก (register.js เรียก)
// เช็คข้อมูลครบ -> เช็คชื่อซ้ำ -> hash รหัสผ่านด้วย bcrypt -> INSERT ลง users
app.post("/api/register", route(async (req, res) => {
    const { username, password, bday, role, email } = req.body;
    if (!username || !password || !bday || !role) return res.status(400).json({ error: "กรอกข้อมูลให้ครบ" });

    const [exist] = await db.query("SELECT id FROM users WHERE username = ?", [username]);
    if (exist.length) return res.status(409).json({ error: "มีชื่อผู้ใช้นี้แล้ว" });

    // display_name (ชื่อที่โชว์) = username ไปก่อน แก้ทีหลังได้ที่ Edit Profile
    await db.query("INSERT INTO users (username, display_name, password, bday, role, email) VALUES (?, ?, ?, ?, ?, ?)",
        [username, username, await bcrypt.hash(password, 10), bday, role, email || null]);
    res.json({ ok: true });
}));

// POST /api/login: ล็อกอิน (login.js เรียก)
// หา user จาก username -> bcrypt.compare เทียบรหัสผ่านกับ hash -> ถูกต้องแล้วเก็บข้อมูลลง req.session.user
app.post("/api/login", route(async (req, res) => {
    const { username, password } = req.body;
    const [[user]] = await db.query("SELECT * FROM users WHERE username = ?", [username]);
    if (!user) return res.status(401).json({ error: "ไม่พบผู้ใช้นี้" });
    if (!(await bcrypt.compare(password, user.password))) return res.status(401).json({ error: "รหัสผ่านไม่ถูกต้อง" });

    // username = ไว้ล็อกอิน (แก้ไม่ได้), display_name = ชื่อที่โชว์ (แก้ได้)
    req.session.user = {
        id: user.id, username: user.username, display_name: nameOf(user),
        role: user.role, favCup: parseCups(user.fav_cup)
    };
    res.json({ ok: true, user: req.session.user });
}));

// ล็อกอินแบบ guest (ไม่เขียนลง DB, สำหรับทดสอบ)
// POST /api/guest: เข้าแบบ guest (ไม่ต้องสมัคร) สร้าง session ชั่วคราว ไม่บันทึกลง users
app.post("/api/guest", (req, res) => {
    const now = Date.now();
    req.session.user = { id: "guest_" + now, username: "guest_" + now, display_name: "Guest-" + String(now).slice(-4), role: "master", guest: true };
    res.json({ ok: true, user: req.session.user });
});

// GET /api/me: ข้อมูลของคนที่ล็อกอินอยู่ (auth.js เรียกทุกหน้า) / POST /api/logout: ลบ session = ออกจากระบบ
app.get("/api/me", auth, (req, res) => res.json(req.session.user));
app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));

// Edit Profile -> Confirm: ชื่อที่โชว์, Role, Drinks
// POST /api/profile: บันทึก Edit Profile (ชื่อที่โชว์, Role, Drinks)
// guest ไม่ได้บันทึกลง DB เก็บแค่ใน session, Object.assign อัปเดต session ให้หน้าอื่นเห็นค่าใหม่ทันที
app.post("/api/profile", auth, route(async (req, res, me) => {
    const display_name = String(req.body.display_name || "").trim();
    const role = String(req.body.role || me.role || "master").toLowerCase();
    const favCup = parseCups(req.body.favCup);
    if (!display_name) return res.status(400).json({ error: "กรุณากรอกชื่อ" });
    if (!["master", "maid"].includes(role)) return res.status(400).json({ error: "Role ไม่ถูกต้อง" });

    if (!me.guest) {
        await db.query("UPDATE users SET display_name = ?, role = ?, fav_cup = ? WHERE id = ?",
            [display_name, role, JSON.stringify(favCup), me.id]);
    }
    Object.assign(me, { display_name, role, favCup });
    res.json({ ok: true, user: me });
}));

// ปุ่มสลับ Master/Maid บน navbar
// POST /api/role: ปุ่มสลับ Master/Maid บน navbar (auth.js เรียก)
app.post("/api/role", auth, route(async (req, res, me) => {
    const role = String(req.body.role || "").toLowerCase();
    if (!["master", "maid"].includes(role)) return res.status(400).json({ error: "Role ไม่ถูกต้อง" });
    if (!me.guest) await db.query("UPDATE users SET role = ? WHERE id = ?", [role, me.id]);
    me.role = role;
    res.json({ ok: true, role });
}));

// Interests (guest เก็บแค่ใน session)
// GET /api/interests: ดึง Interests (เก็บใน DB เป็นข้อความ JSON จึงต้อง JSON.parse)
app.get("/api/interests", auth, route(async (req, res, me) => {
    if (me.guest) return res.json(me.interests || []);
    const [[row]] = await db.query("SELECT interests FROM users WHERE id = ?", [me.id]);
    let list = [];
    try { list = JSON.parse((row && row.interests) || "[]"); } catch (e) { list = []; }
    res.json(Array.isArray(list) ? list : []);
}));

// POST /api/interests: บันทึก Interests
// new Set = ตัดค่าซ้ำ, slice(0, 30) = ข้อความละไม่เกิน 30 ตัว และไม่เกิน 30 อัน
app.post("/api/interests", auth, route(async (req, res, me) => {
    const raw = Array.isArray(req.body.interests) ? req.body.interests : [];
    const list = [...new Set(raw.map(x => String(x).trim().slice(0, 30)).filter(Boolean))].slice(0, 30);
    if (me.guest) me.interests = list;
    else await db.query("UPDATE users SET interests = ? WHERE id = ?", [JSON.stringify(list), me.id]);
    res.json({ ok: true, interests: list });
}));

// ================= โพสต์ =================
// ชื่อผู้โพสต์ใช้ชื่อล่าสุดจากบัญชี + จำนวนไลก์ + ฉันกดไลก์หรือยัง
// SELECT_POSTS: SQL ดึงโพสต์ที่ใช้ร่วมกันหลาย route
// - LEFT JOIN users เพื่อใช้ชื่อล่าสุดของคนโพสต์ (เปลี่ยนชื่อแล้วโพสต์เก่าเปลี่ยนตาม)
// - likeCount = นับใจ, liked = เรากดใจโพสต์นี้หรือยัง (? ตัวแรก = key ของเรา)
const SELECT_POSTS = `
    SELECT p.*, COALESCE(u.display_name, p.username) AS username,
           (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS "likeCount",
           EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.liker_key = ?) AS liked
    FROM posts p LEFT JOIN users u ON u.id = p.user_id`;

// POST /api/posts: สร้างโพสต์ใหม่ (myprofile.js เรียก)
// upload.single("image") รับไฟล์รูป 1 รูป -> images.save -> INSERT ลง posts
app.post("/api/posts", auth, upload.single("image"), route(async (req, res, me) => {
    const topic = String(req.body.topic || "").trim();
    const content = String(req.body.content || "").trim();
    if (!topic || !content) return res.status(400).json({ error: "กรอก Topic และ Description ให้ครบ" });

    const image = await images.save(req.file);
    const [result] = await db.query("INSERT INTO posts (user_id, username, topic, content, image) VALUES (?, ?, ?, ?, ?)",
        [dbIdOf(me), nameOf(me), topic, content, image]);
    res.json({ ok: true, id: result.insertId });
}));

// /api/posts = ทุกคน (Feed), /api/posts?mine=1 = ของฉัน (My Feed) เรียงใหม่สุดก่อน
// GET /api/posts: ดึงโพสต์ (?mine=1 = เฉพาะของฉัน ใช้ในหน้า My Profile)
app.get("/api/posts", route(async (req, res, me) => {
    const key = me ? keyOf(me) : null;
    if (req.query.mine) {
        if (!me) return res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });
        const [rows] = await db.query(SELECT_POSTS + " WHERE p.user_id = ? OR (p.user_id IS NULL AND p.username = ?) ORDER BY p.created_at DESC",
            [key, dbIdOf(me), nameOf(me)]);
        return res.json(rows);
    }
    const [rows] = await db.query(SELECT_POSTS + " ORDER BY p.created_at DESC", [key]);
    res.json(rows);
}));

// GET /api/posts/:id: ดึงโพสต์เดียว (หน้า viewfeed / editfeed) ไม่เจอ -> 404
app.get("/api/posts/:id", route(async (req, res, me) => {
    const [[post]] = await db.query(SELECT_POSTS + " WHERE p.id = ?", [me ? keyOf(me) : null, req.params.id]);
    if (!post) return res.status(404).json({ error: "ไม่พบโพสต์นี้" });
    res.json(post);
}));

// หาโพสต์ + เช็คว่าเป็นเจ้าของ (ไม่ใช่ -> ตอบ error แล้วคืน null)
// findOwnPost: หาโพสต์ + เช็คว่าเป็นเจ้าของ (ไม่ใช่เจ้าของ -> 403 ห้ามแก้/ลบ)
async function findOwnPost(req, res, me) {
    const [[post]] = await db.query("SELECT * FROM posts WHERE id = ?", [req.params.id]);
    if (!post) return res.status(404).json({ error: "ไม่พบโพสต์นี้" }) && null;
    if (!isOwner(post, me)) return res.status(403).json({ error: "แก้/ลบได้เฉพาะโพสต์ของตัวเอง" }) && null;
    return post;
}

// PUT /api/posts/:id: แก้ไขโพสต์ (editfeed.js เรียก) ต้องเป็นเจ้าของเท่านั้น
app.put("/api/posts/:id", auth, upload.single("image"), route(async (req, res, me) => {
    const topic = String(req.body.topic || "").trim();
    const content = String(req.body.content || "").trim();
    if (!topic || !content) return res.status(400).json({ error: "กรอก Topic และ Description ให้ครบ" });

    const post = await findOwnPost(req, res, me);
    if (!post) return;
    const image = req.file ? await images.save(req.file) : post.image; // ไม่เลือกรูปใหม่ = ใช้รูปเดิม
    await db.query("UPDATE posts SET topic = ?, content = ?, image = ? WHERE id = ?", [topic, content, image, post.id]);
    if (image !== post.image) images.remove(post.image); // ลบรูปเก่าที่ไม่ใช้แล้ว
    res.json({ ok: true });
}));

// ลบโพสต์ (likes / comments ลบตามอัตโนมัติด้วย ON DELETE CASCADE)
// DELETE /api/posts/:id: ลบโพสต์ + ลบรูปของโพสต์นั้น
app.delete("/api/posts/:id", auth, route(async (req, res, me) => {
    const post = await findOwnPost(req, res, me);
    if (!post) return;
    await db.query("DELETE FROM posts WHERE id = ?", [post.id]);
    images.remove(post.image);
    res.json({ ok: true });
}));

// กด/ยกเลิกกดใจ
// POST /api/posts/:id/like: กดใจ / ยกเลิกใจ (toggle)
// เคยกดแล้ว -> DELETE (ยกเลิก), ยังไม่เคย -> INSERT (กดใจ) แล้วตอบจำนวนใจล่าสุดกลับไป
app.post("/api/posts/:id/like", auth, route(async (req, res, me) => {
    const params = [req.params.id, keyOf(me)];
    const [existing] = await db.query("SELECT id FROM likes WHERE post_id = ? AND liker_key = ?", params);
    if (existing.length) await db.query("DELETE FROM likes WHERE post_id = ? AND liker_key = ?", params);
    else await db.query("INSERT INTO likes (post_id, liker_key) VALUES (?, ?)", params);
    res.json({ ok: true, liked: !existing.length, likeCount: await likeCount(req.params.id) });
}));

// comment
// GET: ดึงคอมเมนต์ของโพสต์ เรียงเก่าไปใหม่
app.get("/api/posts/:id/comments", route(async (req, res) => {
    const [rows] = await db.query(`SELECT c.*, COALESCE(u.display_name, c.username) AS username
        FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.post_id = ? ORDER BY c.created_at ASC`, [req.params.id]);
    res.json(rows);
}));

// POST: เพิ่มคอมเมนต์ (ไม่เกิน 500 ตัว) แล้วส่งคอมเมนต์ที่เพิ่งสร้างกลับไปแสดงทันที
app.post("/api/posts/:id/comments", auth, route(async (req, res, me) => {
    const content = String(req.body.content || "").trim().slice(0, 500);
    if (!content) return res.status(400).json({ error: "กรุณาพิมพ์ comment" });
    const [result] = await db.query("INSERT INTO comments (post_id, user_id, username, content) VALUES (?, ?, ?, ?)",
        [req.params.id, dbIdOf(me), nameOf(me), content]);
    const [[comment]] = await db.query("SELECT * FROM comments WHERE id = ?", [result.insertId]);
    res.json({ ok: true, comment });
}));

// ================= ของขวัญ =================   ผู้รับผิดชอบ: รพีภาส์ (A)
// นับยอดของขวัญของผู้ใช้ 1 คน (key = "u_<id>" หรือ "g_<id>") จากตาราง gifts
// คืนค่าแบบ: { given: { "1": 3 }, received: { "2": 1 } }
//   given    = เราส่งให้คนอื่น   -> นับแถวที่ sender_key = เรา
//   received = คนอื่นส่งให้เรา  -> นับแถวที่ receiver_key = เรา
//   ตัวเลข key ข้างใน = gift id, value = จำนวนครั้ง
// ใช้ 2 ที่: 1) GET /api/gifts (หน้า Profile)  2) ตอน find_partner (ใส่ในโปรไฟล์ที่อีกฝ่ายเห็นในแชท)
async function getGiftSummary(key) {
    const summary = { given: {}, received: {} };
    if (!key) return summary;                       // ไม่มี session -> ส่งค่าว่าง
    // วนรอบ 2 ครั้ง: รอบแรกนับ given (sender_key), รอบสองนับ received (receiver_key)
    for (const [side, column] of [["given", "sender_key"], ["received", "receiver_key"]]) {
        // GROUP BY gift_id = นับแยกตามชนิดของขวัญ, ::int = แปลงผล COUNT เป็นตัวเลขธรรมดา
        // ชื่อคอลัมน์มาจากโค้ดเราเอง (ไม่ใช่จากผู้ใช้) ส่วนค่า key ส่งผ่าน ? จึงปลอดภัยจาก SQL injection
        const [rows] = await db.query(`SELECT gift_id, COUNT(*)::int AS n FROM gifts WHERE ${column} = ? GROUP BY gift_id`, [key]);
        rows.forEach(r => { summary[side][r.gift_id] = r.n; });
    }
    return summary;
}

// GET /api/gifts -> ยอดของขวัญของคนที่ล็อกอินอยู่ (auth = ต้องล็อกอินก่อน) ใช้ในหน้า myprofile
app.get("/api/gifts", auth, route(async (req, res, me) => res.json(await getGiftSummary(keyOf(me)))));

// ================= แชทสด (Socket.IO) =================   ผู้รับผิดชอบ: รพีภาส์ (A)
// เซิร์ฟเวอร์เป็น "ตัวกลาง" ระหว่างผู้ใช้ 2 คน:
//   - จับคู่คนโรลตรงข้าม (Master <-> Maid) แล้วใส่ไว้ใน "ห้อง" (room) เดียวกัน
//   - รับ event จากคนหนึ่ง แล้วส่งต่อให้คนในห้อง
// ข้อมูลแชทเก็บใน RAM (ตัวแปรด้านล่าง) ไม่ได้บันทึกลง DB ยกเว้น "ของขวัญ" ที่บันทึกลงตาราง gifts
//
// io.to(room).emit(...)     = ส่งให้ "ทุกคนในห้อง" รวมคนส่งด้วย   (ใช้กับข้อความ/สติกเกอร์)
// socket.to(room).emit(...) = ส่งให้ "คนอื่นในห้อง" ไม่รวมคนส่ง   (ใช้กับเปียโน/ของขวัญ)
// socket.emit(...)          = ส่งกลับหาคนนี้คนเดียว

const waiting = { Master: [], Maid: [] };   // คิวรอจับคู่ แยกตามโรล (เก็บ socket.id)
const users = {};                            // socket.id -> { name, role, avatar, favCup, interests, gifts, roomId, partnerId }

// หาโรลตรงข้าม: Master -> Maid, Maid -> Master
const oppositeRole = role => (role === "Master" ? "Maid" : "Master");

// หา key ของผู้ใช้จาก session ที่ผูกกับ socket (เช่น "u_5" หรือ "g_xxx")
// ทำได้เพราะ io.engine.use(sessionMiddleware) ด้านบน ทำให้ socket อ่าน session ของ express ได้
// ใช้เป็น sender_key / receiver_key ตอนบันทึกของขวัญ (ไม่มี session = null)
const socketKey = sock => {
    const user = sock && sock.request.session && sock.request.session.user;
    return user ? keyOf(user) : null;
};

// เอา socket id นี้ออกจากคิวรอทุกโรล (กันค้างอยู่ในคิว)
const removeFromQueue = id => {
    for (const role in waiting) waiting[role] = waiting[role].filter(x => x !== id);
};

// โปรไฟล์ที่ให้อีกฝ่ายเห็น: เลือกส่งเฉพาะบาง field (ไม่ส่ง socket id / roomId / partnerId)
const publicProfile = ({ name, role, avatar, favCup, interests, gifts }) => ({ name, role, avatar, favCup, interests, gifts });

// ออกจากห้องและแจ้งอีกฝ่าย (เรียกตอนกดออก, หาคู่ใหม่, หรือ socket หลุด)
function leaveRoom(socket) {
    const me = users[socket.id];
    if (!me || !me.roomId) return;                    // ไม่ได้อยู่ในห้อง -> ไม่ต้องทำอะไร
    const partner = users[me.partnerId];
    socket.leave(me.roomId);                          // เราออกจากห้อง
    if (partner) {
        io.to(me.partnerId).emit("partner_left", { name: me.name });   // บอกอีกฝ่ายว่าเราออกแล้ว
        const partnerSocket = io.sockets.sockets.get(me.partnerId);
        if (partnerSocket) partnerSocket.leave(me.roomId);             // เอาอีกฝ่ายออกจากห้องด้วย
        partner.roomId = partner.partnerId = null;
    }
    me.roomId = me.partnerId = null;
}

// ทุกครั้งที่มีผู้ใช้เปิดหน้าแชท (เรียก io() ใน chat.js) จะเข้าฟังก์ชันนี้ 1 ครั้ง ได้ socket ของคนนั้น
io.on("connection", socket => {
    socket.emit("your_id", socket.id);    // บอก client ว่า id ของตัวเองคืออะไร

    // ตัวช่วย: คืนข้อมูลของเราถ้าอยู่ในห้องแชท (ไม่อยู่ = null -> event ด้านล่างจะไม่ทำงาน)
    const inRoom = () => (users[socket.id] && users[socket.id].roomId ? users[socket.id] : null);
    // เวลาปัจจุบันแบบ ISO (ใช้เวลาของเซิร์ฟเวอร์ ทั้งสองฝั่งจะเห็นเวลาเดียวกัน)
    const now = () => new Date().toISOString();

    // ---------- เริ่มหาคู่สนทนา ----------
    // data = { name, role, favCup, interests } จาก getMyProfile() ใน chat.js
    socket.on("find_partner", async (data = {}) => {
        // ดึงยอดของขวัญจาก DB มาใส่โปรไฟล์ (ถ้า error ใช้ค่าว่าง ไม่ให้หาคู่พัง)
        let gifts = { given: {}, received: {} };
        try { gifts = await getGiftSummary(socketKey(socket)); } catch (e) { console.error(e); }

        // ตรวจ/ทำความสะอาดข้อมูลจาก client (ไม่เชื่อ client 100%)
        const role = data.role === "Maid" ? "Maid" : "Master";
        const interests = (Array.isArray(data.interests) ? data.interests : []).map(i => String(i).slice(0, 30)).slice(0, 20);

        // ถ้าเคยอยู่ห้องเก่า/คิวเก่า -> ออกก่อน
        leaveRoom(socket);
        removeFromQueue(socket.id);

        // บันทึกข้อมูลของเรา (ชื่อยาวสุด 30 ตัว, รูปตามโรล)
        users[socket.id] = {
            name: String(data.name || "Guest").slice(0, 30), role,
            avatar: role === "Maid" ? "../images/maid.png" : "../images/master.png",
            favCup: parseCups(data.favCup), interests, gifts, roomId: null, partnerId: null
        };

        // มีคนโรลตรงข้ามรออยู่ -> จับคู่เลย (เอาคนแรกในคิว = ใครรอก่อนได้ก่อน)
        // ไม่มี -> ใส่ตัวเองเข้าคิวของโรลตัวเอง แล้วรอ
        const partnerId = waiting[oppositeRole(role)].shift();
        if (partnerId && users[partnerId]) {
            const roomId = "room_" + partnerId + "_" + socket.id;   // ชื่อห้องไม่ซ้ำ
            const me = users[socket.id], partner = users[partnerId];
            socket.join(roomId);                                   // เราเข้าห้อง
            io.sockets.sockets.get(partnerId).join(roomId);        // อีกฝ่ายเข้าห้อง
            Object.assign(me, { roomId, partnerId });              // จำว่าใครคู่กับใคร
            Object.assign(partner, { roomId, partnerId: socket.id });
            socket.emit("matched", publicProfile(partner));        // ส่งโปรไฟล์อีกฝ่ายให้เรา
            io.to(partnerId).emit("matched", publicProfile(me));   // ส่งโปรไฟล์เราให้อีกฝ่าย
        } else {
            waiting[role].push(socket.id);
            socket.emit("waiting", { lookingFor: oppositeRole(role) });
        }
    });

    // ---------- ข้อความ (รวม Quick Phrases) ----------
    // ตัดช่องว่าง + จำกัด 500 ตัวอักษร แล้วส่งให้ทุกคนในห้อง (รวมคนส่ง ให้เห็นข้อความตัวเองด้วย)
    socket.on("chat_message", text => {
        const me = inRoom();
        const message = String(text || "").trim().slice(0, 500);
        if (me && message) io.to(me.roomId).emit("chat_message", { from: socket.id, name: me.name, text: message, time: now() });
    });

    // ---------- สติกเกอร์ ----------
    // ส่งแค่ id หน้าเว็บหารูปเองจาก stickers.js (ประหยัดข้อมูล + กันส่ง URL แปลกๆ)
    socket.on("sticker", stickerId => {
        const me = inRoom();
        if (me) io.to(me.roomId).emit("sticker", { from: socket.id, name: me.name, stickerId: Number(stickerId), time: now() });
    });

    // ---------- เปียโน ----------
    // index 0-12 ตาม notes ใน piano.js (เช็คว่าเป็นจำนวนเต็มในช่วงนี้เท่านั้น)
    // ใช้ socket.to -> ส่งให้อีกฝ่ายอย่างเดียว (ฝั่งเราเล่นเสียงเองอยู่แล้วใน piano.js)
    socket.on("piano_note", index => {
        const me = inRoom(), i = Number(index);
        if (me && Number.isInteger(i) && i >= 0 && i <= 12) socket.to(me.roomId).emit("piano_note", { index: i, name: me.name });
    });

    // ---------- Serve: ส่งของขวัญ ----------
    // id 1-50 ตาม serve_tea.js -> 1) แจ้งอีกฝ่าย  2) บันทึกลง DB  3) อัปเดตยอดในโปรไฟล์ทั้งสองฝั่ง
    socket.on("gift", giftId => {
        const me = inRoom(), id = Number(giftId);
        if (!me || !Number.isInteger(id) || id < 1 || id > 50) return;

        // 1) ส่งให้อีกฝ่ายเปิด popup "ได้รับของขวัญ"
        socket.to(me.roomId).emit("gift", { giftId: id, name: me.name, time: now() });

        // 2) บันทึกลงตาราง gifts (เฉพาะเมื่อรู้ key ทั้งผู้ส่งและผู้รับ)
        const senderKey = socketKey(socket);
        const receiverKey = socketKey(io.sockets.sockets.get(me.partnerId));
        if (senderKey && receiverKey) {
            db.query("INSERT INTO gifts (sender_key, receiver_key, gift_id) VALUES (?, ?, ?)", [senderKey, receiverKey, id])
                .catch(console.error);
        }

        // 3) บวกยอดในหน่วยความจำ: เรา "ให้" +1, อีกฝ่าย "ได้รับ" +1
        //    แล้วส่ง partner_update ให้ทั้งสองฝั่งวาดโปรไฟล์ของ "คู่สนทนา" ใหม่
        me.gifts.given[id] = (me.gifts.given[id] || 0) + 1;
        const partner = users[me.partnerId];
        if (partner) {
            partner.gifts.received[id] = (partner.gifts.received[id] || 0) + 1;
            socket.emit("partner_update", publicProfile(partner));   // เราเห็นยอด received ของอีกฝ่ายเพิ่ม
            io.to(me.partnerId).emit("partner_update", publicProfile(me)); // อีกฝ่ายเห็นยอด given ของเราเพิ่ม
        }
    });

    // ---------- ออกจากแชท ----------
    // กดปุ่มออก / กดลิงก์ออก -> ออกจากห้อง + ออกจากคิว (ข้อมูลใน users ยังอยู่ เผื่อหาคู่ใหม่)
    socket.on("leave_chat", () => { leaveRoom(socket); removeFromQueue(socket.id); });
    // ปิดแท็บ / refresh / เน็ตหลุด -> เหมือนกดออก + ลบข้อมูลผู้ใช้นี้ทิ้ง
    socket.on("disconnect", () => { leaveRoom(socket); removeFromQueue(socket.id); delete users[socket.id]; });
});

// ================= เริ่ม server: เตรียม DB ให้เสร็จก่อน =================
// เปิด server หลังจาก DB พร้อมแล้วเท่านั้น (สร้างตารางเสร็จก่อนค่อยรับผู้ใช้)
// ต่อ DB ไม่ได้ -> แสดงสาเหตุที่น่าจะเป็น แล้วปิดโปรแกรม
console.log("กำลังเชื่อมต่อ Supabase...");
initDatabase()
    .then(() => {
        console.log("เชื่อมต่อ Supabase สำเร็จ ตารางพร้อมใช้งาน");
        console.log(images.remote ? "รูปโพสต์: เก็บใน Supabase Storage" : "รูปโพสต์: เก็บในโฟลเดอร์ uploads (ยังไม่ได้ตั้ง SUPABASE_URL / SUPABASE_SECRET_KEY)");
        server.listen(PORT, () => console.log(`Okaeri Master! running at http://localhost:${PORT}/`));
    })
    .catch(err => {
        console.error("เชื่อมต่อ/เตรียม database ไม่สำเร็จ:", err.message);
        console.error("-> เช็คค่าในไฟล์ .env (DATABASE_URL ใช้ลิงก์แบบ Session pooler, รหัสผ่านถูกไหม)");
        process.exit(1);
    });
