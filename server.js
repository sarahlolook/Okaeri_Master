// Okaeri Master! - Live Chat server (Express + Socket.IO)
// วิธีรัน: npm install  แล้ว  node server.js
// เปิด http://localhost:3000/livechat/livechat.html

const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// เสิร์ฟไฟล์หน้าเว็บทั้งหมดจากโฟลเดอร์โปรเจค
app.use(express.static(path.join(__dirname)));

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
    return { name: user.name, role: user.role, avatar: user.avatar };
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
    socket.on("find_partner", data => {
        const role = data && data.role === "Maid" ? "Maid" : "Master";
        const name = String((data && data.name) || "Guest").slice(0, 30);
        const avatar = role === "Maid" ? "../images/maid.png" : "../images/master.png";

        leaveRoom(socket);
        removeFromQueue(socket.id);
        users[socket.id] = { name, role, avatar, roomId: null, partnerId: null };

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

server.listen(PORT, () => {
    console.log(`Okaeri Master! running at http://localhost:${PORT}/livechat/livechat.html`);
});
