// Okaeri Master! - server (Express + Socket.IO + Supabase)
// วิธีรัน: ใส่ค่าในไฟล์ .env (ดูตัวอย่างใน .env.example) แล้ว npm install และ npm start
// เปิด http://localhost:3000 (หน้าแรก index.html: สมัคร / ล็อกอิน)

require("dotenv").config();
const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const { Server } = require("socket.io");
const { Pool } = require("pg");
const bcrypt = require("bcrypt");
const session = require("express-session");
const multer = require("multer");

const { DATABASE_URL, SUPABASE_SECRET_KEY, SESSION_SECRET } = process.env;
// ใช้แค่ https://xxxx.supabase.co (ตัด /rest/v1 หรือ path อื่นที่เผลอคัดลอกมาออก)
const SUPABASE_URL = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : "";
const PORT = process.env.PORT || 3000;
if (!DATABASE_URL) {
    console.error("ยังไม่ได้ตั้งค่า DATABASE_URL ในไฟล์ .env (ดูวิธีใน .env.example)");
    process.exit(1);
}

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// ================= Database (Supabase PostgreSQL) =================
const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL) ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000 // ต่อไม่ติดภายใน 15 วิ ให้ขึ้น error แทนการค้างเงียบ
});

// เขียน SQL ด้วย ? ได้ (แปลงเป็น $1, $2, ...) คืนค่า [rows] / ถ้าเป็น INSERT คืน [{ insertId }]
const db = {
    async query(sql, params = []) {
        let n = 0;
        let text = sql.replace(/\?/g, () => "$" + (++n));
        const isInsert = /^\s*INSERT\s/i.test(text);
        if (isInsert) text += " RETURNING id";
        const { rows } = await pool.query(text, params);
        return isInsert ? [{ insertId: rows[0] && rows[0].id }] : [rows];
    }
};

// ตารางทั้งหมด: สร้างให้เองตอนเปิด server (IF NOT EXISTS = รันซ้ำได้ ข้อมูลเดิมไม่หาย)
const TABLES = {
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
    posts: `id SERIAL PRIMARY KEY,
            user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
            username VARCHAR(50) NOT NULL,
            topic VARCHAR(200) NOT NULL,
            content TEXT NOT NULL,
            image VARCHAR(255),           -- ลิงก์รูป (Supabase Storage หรือ /uploads/...)
            created_at TIMESTAMPTZ DEFAULT now()`,
    likes: `id SERIAL PRIMARY KEY,
            post_id INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
            liker_key VARCHAR(64) NOT NULL, -- "u_<id>" = บัญชีจริง, "g_<id>" = guest
            created_at TIMESTAMPTZ DEFAULT now(),
            UNIQUE (post_id, liker_key)`,
    comments: `id SERIAL PRIMARY KEY,
            post_id INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
            user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
            username VARCHAR(50) NOT NULL,
            content VARCHAR(500) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT now()`,
    gifts: `id SERIAL PRIMARY KEY,
            sender_key VARCHAR(64) NOT NULL,   -- key แบบเดียวกับ likes
            receiver_key VARCHAR(64) NOT NULL,
            gift_id INT NOT NULL,
            created_at TIMESTAMPTZ DEFAULT now()`,
    user_sessions: `sid VARCHAR(255) PRIMARY KEY, -- สถานะล็อกอิน (ไม่หายตอน server หลับ)
            sess JSON NOT NULL,
            expire TIMESTAMPTZ NOT NULL`
};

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
const callback = cb => [() => cb && cb(), err => cb && cb(err)];
class DbSessionStore extends session.Store {
    get(sid, cb) {
        pool.query("SELECT sess FROM user_sessions WHERE sid = $1 AND expire > now()", [sid])
            .then(r => cb(null, r.rows[0] ? r.rows[0].sess : null), cb);
    }
    set(sid, sess, cb) {
        const expire = new Date(Date.now() + (sess.cookie.maxAge || 86400000));
        pool.query(`INSERT INTO user_sessions (sid, sess, expire) VALUES ($1, $2, $3)
                    ON CONFLICT (sid) DO UPDATE SET sess = $2, expire = $3`, [sid, sess, expire])
            .then(...callback(cb));
    }
    destroy(sid, cb) {
        pool.query("DELETE FROM user_sessions WHERE sid = $1", [sid]).then(...callback(cb));
    }
}

// ================= รูปโพสต์ =================
// มี SUPABASE_URL + SUPABASE_SECRET_KEY ใน .env -> เก็บใน Supabase Storage (รูปไม่หาย)
// ไม่มี -> เก็บในโฟลเดอร์ uploads ในเครื่อง (ใช้ทดสอบในคอมตัวเอง)
const BUCKET = "post-images";
const uploadDir = path.join(__dirname, "uploads");
const images = {
    remote: Boolean(SUPABASE_URL && SUPABASE_SECRET_KEY),
    api(p, options = {}) {
        const key = SUPABASE_SECRET_KEY;
        return fetch(`${SUPABASE_URL}/storage/v1/${p}`, {
            ...options,
            headers: { apikey: key, Authorization: `Bearer ${key}`, ...options.headers }
        });
    },
    publicPrefix() {
        return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;
    },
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
    remove(url) {
        if (!url) return;
        if (url.startsWith("/uploads/")) return fs.unlink(path.join(uploadDir, path.basename(url)), () => {});
        if (this.remote && url.startsWith(this.publicPrefix())) {
            this.api(`object/${BUCKET}/${path.basename(url)}`, { method: "DELETE" }).catch(console.error);
        }
    }
};

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (req, file, cb) => cb(null, file.mimetype.startsWith("image/"))
});

// ================= middleware =================
app.use(express.json());
app.use(express.static(__dirname));
app.use("/uploads", express.static(uploadDir));
const sessionMiddleware = session({
    store: new DbSessionStore(),
    secret: SESSION_SECRET || "okaeri-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 } // 1 วัน
});
app.use(sessionMiddleware);
io.engine.use(sessionMiddleware); // ให้ Socket.IO รู้ว่าใครล็อกอินอยู่

// ================= ตัวช่วย =================
// ต้องล็อกอินก่อน
const auth = (req, res, next) =>
    req.session.user ? next() : res.status(401).json({ error: "ยังไม่ได้ล็อกอิน" });
// ครอบ route: ถ้าเกิด error ตอบ 500 แทนการค้าง
const route = fn => async (req, res) => {
    try { await fn(req, res, req.session.user); } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server error" });
    }
};
const nameOf = user => user.display_name || user.username;
const dbIdOf = user => (user.guest ? null : user.id);             // guest ไม่มีบัญชีใน DB
const keyOf = user => (user.guest ? "g_" : "u_") + user.id;       // ใช้ใน likes / gifts
const isOwner = (post, me) => me.guest
    ? post.user_id === null && post.username === nameOf(me)
    : post.user_id === me.id;
const likeCount = async postId =>
    (await db.query("SELECT COUNT(*)::int AS n FROM likes WHERE post_id = ?", [postId]))[0][0].n;

// Drinks ที่เลือกได้ (ตรงกับ value ของ checkbox ใน editprofile.html)
const CUP_VALUES = ["cup1", "cup2", "cup3"];
function parseCups(raw) {
    let list = [];
    try { list = Array.isArray(raw) ? raw : JSON.parse(raw || "[]"); } catch (e) { list = []; }
    return list.map(String).filter(c => CUP_VALUES.includes(c)).slice(0, 3);
}

// ================= บัญชี =================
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
app.post("/api/guest", (req, res) => {
    const now = Date.now();
    req.session.user = { id: "guest_" + now, username: "guest_" + now, display_name: "Guest-" + String(now).slice(-4), role: "master", guest: true };
    res.json({ ok: true, user: req.session.user });
});

app.get("/api/me", auth, (req, res) => res.json(req.session.user));
app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));

// Edit Profile -> Confirm: ชื่อที่โชว์, Role, Drinks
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
app.post("/api/role", auth, route(async (req, res, me) => {
    const role = String(req.body.role || "").toLowerCase();
    if (!["master", "maid"].includes(role)) return res.status(400).json({ error: "Role ไม่ถูกต้อง" });
    if (!me.guest) await db.query("UPDATE users SET role = ? WHERE id = ?", [role, me.id]);
    me.role = role;
    res.json({ ok: true, role });
}));

// Interests (guest เก็บแค่ใน session)
app.get("/api/interests", auth, route(async (req, res, me) => {
    if (me.guest) return res.json(me.interests || []);
    const [[row]] = await db.query("SELECT interests FROM users WHERE id = ?", [me.id]);
    let list = [];
    try { list = JSON.parse((row && row.interests) || "[]"); } catch (e) { list = []; }
    res.json(Array.isArray(list) ? list : []);
}));

app.post("/api/interests", auth, route(async (req, res, me) => {
    const raw = Array.isArray(req.body.interests) ? req.body.interests : [];
    const list = [...new Set(raw.map(x => String(x).trim().slice(0, 30)).filter(Boolean))].slice(0, 30);
    if (me.guest) me.interests = list;
    else await db.query("UPDATE users SET interests = ? WHERE id = ?", [JSON.stringify(list), me.id]);
    res.json({ ok: true, interests: list });
}));

// ================= โพสต์ =================
// ชื่อผู้โพสต์ใช้ชื่อล่าสุดจากบัญชี + จำนวนไลก์ + ฉันกดไลก์หรือยัง
const SELECT_POSTS = `
    SELECT p.*, COALESCE(u.display_name, p.username) AS username,
           (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS "likeCount",
           EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.liker_key = ?) AS liked
    FROM posts p LEFT JOIN users u ON u.id = p.user_id`;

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

app.get("/api/posts/:id", route(async (req, res, me) => {
    const [[post]] = await db.query(SELECT_POSTS + " WHERE p.id = ?", [me ? keyOf(me) : null, req.params.id]);
    if (!post) return res.status(404).json({ error: "ไม่พบโพสต์นี้" });
    res.json(post);
}));

// หาโพสต์ + เช็คว่าเป็นเจ้าของ (ไม่ใช่ -> ตอบ error แล้วคืน null)
async function findOwnPost(req, res, me) {
    const [[post]] = await db.query("SELECT * FROM posts WHERE id = ?", [req.params.id]);
    if (!post) return res.status(404).json({ error: "ไม่พบโพสต์นี้" }) && null;
    if (!isOwner(post, me)) return res.status(403).json({ error: "แก้/ลบได้เฉพาะโพสต์ของตัวเอง" }) && null;
    return post;
}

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
app.delete("/api/posts/:id", auth, route(async (req, res, me) => {
    const post = await findOwnPost(req, res, me);
    if (!post) return;
    await db.query("DELETE FROM posts WHERE id = ?", [post.id]);
    images.remove(post.image);
    res.json({ ok: true });
}));

// กด/ยกเลิกกดใจ
app.post("/api/posts/:id/like", auth, route(async (req, res, me) => {
    const params = [req.params.id, keyOf(me)];
    const [existing] = await db.query("SELECT id FROM likes WHERE post_id = ? AND liker_key = ?", params);
    if (existing.length) await db.query("DELETE FROM likes WHERE post_id = ? AND liker_key = ?", params);
    else await db.query("INSERT INTO likes (post_id, liker_key) VALUES (?, ?)", params);
    res.json({ ok: true, liked: !existing.length, likeCount: await likeCount(req.params.id) });
}));

// comment
app.get("/api/posts/:id/comments", route(async (req, res) => {
    const [rows] = await db.query(`SELECT c.*, COALESCE(u.display_name, c.username) AS username
        FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.post_id = ? ORDER BY c.created_at ASC`, [req.params.id]);
    res.json(rows);
}));

app.post("/api/posts/:id/comments", auth, route(async (req, res, me) => {
    const content = String(req.body.content || "").trim().slice(0, 500);
    if (!content) return res.status(400).json({ error: "กรุณาพิมพ์ comment" });
    const [result] = await db.query("INSERT INTO comments (post_id, user_id, username, content) VALUES (?, ?, ?, ?)",
        [req.params.id, dbIdOf(me), nameOf(me), content]);
    const [[comment]] = await db.query("SELECT * FROM comments WHERE id = ?", [result.insertId]);
    res.json({ ok: true, comment });
}));

// ================= ของขวัญ =================
// สรุปยอด: { given: { "1": 3 }, received: { "2": 1 } } (key = gift id)
async function getGiftSummary(key) {
    const summary = { given: {}, received: {} };
    if (!key) return summary;
    for (const [side, column] of [["given", "sender_key"], ["received", "receiver_key"]]) {
        const [rows] = await db.query(`SELECT gift_id, COUNT(*)::int AS n FROM gifts WHERE ${column} = ? GROUP BY gift_id`, [key]);
        rows.forEach(r => { summary[side][r.gift_id] = r.n; });
    }
    return summary;
}

app.get("/api/gifts", auth, route(async (req, res, me) => res.json(await getGiftSummary(keyOf(me)))));

// ================= แชทสด (Socket.IO) =================
const waiting = { Master: [], Maid: [] };   // คิวรอจับคู่ แยกตามโรล
const users = {};                            // socket.id -> { name, role, avatar, favCup, interests, gifts, roomId, partnerId }

const oppositeRole = role => (role === "Master" ? "Maid" : "Master");
const socketKey = sock => {
    const user = sock && sock.request.session && sock.request.session.user;
    return user ? keyOf(user) : null;
};
const removeFromQueue = id => {
    for (const role in waiting) waiting[role] = waiting[role].filter(x => x !== id);
};
// โปรไฟล์ที่ให้อีกฝ่ายเห็น (ไม่ส่ง socket id)
const publicProfile = ({ name, role, avatar, favCup, interests, gifts }) => ({ name, role, avatar, favCup, interests, gifts });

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
        partner.roomId = partner.partnerId = null;
    }
    me.roomId = me.partnerId = null;
}

io.on("connection", socket => {
    socket.emit("your_id", socket.id);
    const inRoom = () => (users[socket.id] && users[socket.id].roomId ? users[socket.id] : null);
    const now = () => new Date().toISOString();

    // เริ่มหาคู่สนทนา
    socket.on("find_partner", async (data = {}) => {
        let gifts = { given: {}, received: {} };
        try { gifts = await getGiftSummary(socketKey(socket)); } catch (e) { console.error(e); }

        const role = data.role === "Maid" ? "Maid" : "Master";
        const interests = (Array.isArray(data.interests) ? data.interests : []).map(i => String(i).slice(0, 30)).slice(0, 20);
        leaveRoom(socket);
        removeFromQueue(socket.id);
        users[socket.id] = {
            name: String(data.name || "Guest").slice(0, 30), role,
            avatar: role === "Maid" ? "../images/maid.png" : "../images/master.png",
            favCup: parseCups(data.favCup), interests, gifts, roomId: null, partnerId: null
        };

        // มีคนโรลตรงข้ามรออยู่ -> จับคู่เลย ไม่มี -> เข้าคิว
        const partnerId = waiting[oppositeRole(role)].shift();
        if (partnerId && users[partnerId]) {
            const roomId = "room_" + partnerId + "_" + socket.id;
            const me = users[socket.id], partner = users[partnerId];
            socket.join(roomId);
            io.sockets.sockets.get(partnerId).join(roomId);
            Object.assign(me, { roomId, partnerId });
            Object.assign(partner, { roomId, partnerId: socket.id });
            socket.emit("matched", publicProfile(partner));
            io.to(partnerId).emit("matched", publicProfile(me));
        } else {
            waiting[role].push(socket.id);
            socket.emit("waiting", { lookingFor: oppositeRole(role) });
        }
    });

    socket.on("chat_message", text => {
        const me = inRoom();
        const message = String(text || "").trim().slice(0, 500);
        if (me && message) io.to(me.roomId).emit("chat_message", { from: socket.id, name: me.name, text: message, time: now() });
    });

    // สติกเกอร์ (ส่งแค่ id หน้าเว็บหารูปเอง)
    socket.on("sticker", stickerId => {
        const me = inRoom();
        if (me) io.to(me.roomId).emit("sticker", { from: socket.id, name: me.name, stickerId: Number(stickerId), time: now() });
    });

    // เปียโน: index 0-12 ตาม notes ใน piano.js
    socket.on("piano_note", index => {
        const me = inRoom(), i = Number(index);
        if (me && Number.isInteger(i) && i >= 0 && i <= 12) socket.to(me.roomId).emit("piano_note", { index: i, name: me.name });
    });

    // Serve: ส่งของขวัญ (id 1-50 ตาม serve_tea.js) + บันทึกลง DB + อัปเดตยอดในโปรไฟล์ทั้งสองฝั่ง
    socket.on("gift", giftId => {
        const me = inRoom(), id = Number(giftId);
        if (!me || !Number.isInteger(id) || id < 1 || id > 50) return;
        socket.to(me.roomId).emit("gift", { giftId: id, name: me.name, time: now() });

        const senderKey = socketKey(socket);
        const receiverKey = socketKey(io.sockets.sockets.get(me.partnerId));
        if (senderKey && receiverKey) {
            db.query("INSERT INTO gifts (sender_key, receiver_key, gift_id) VALUES (?, ?, ?)", [senderKey, receiverKey, id])
                .catch(console.error);
        }
        me.gifts.given[id] = (me.gifts.given[id] || 0) + 1;
        const partner = users[me.partnerId];
        if (partner) {
            partner.gifts.received[id] = (partner.gifts.received[id] || 0) + 1;
            socket.emit("partner_update", publicProfile(partner));
            io.to(me.partnerId).emit("partner_update", publicProfile(me));
        }
    });

    socket.on("leave_chat", () => { leaveRoom(socket); removeFromQueue(socket.id); });
    socket.on("disconnect", () => { leaveRoom(socket); removeFromQueue(socket.id); delete users[socket.id]; });
});

// ================= เริ่ม server: เตรียม DB ให้เสร็จก่อน =================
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
