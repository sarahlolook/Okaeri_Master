// =====================================================================
// Okaeri Master! - Live Chat (ฝั่งหน้าเว็บ / client)   ผู้รับผิดชอบ: รพีภาส์ (A)
// ---------------------------------------------------------------------
// ไฟล์นี้ทำงานในหน้า livechat.html ทำหน้าที่ 3 อย่างหลัก
//   ข้อ 6: สุ่มจับคู่ผู้ใช้ "คนละโรล" (Master <-> Maid) + ดูโปรไฟล์อีกฝ่าย
//   ข้อ 7: คุยกันได้แบบ real-time (ข้อความ, Quick Phrases, สติกเกอร์, ของขวัญ, เปียโน)
//   ข้อ 8: ถ้ากดลิงก์ไปหน้าอื่นระหว่างคุย -> ถามก่อนว่าจะออกจากบทสนทนาไหม
//
// หลักการ: หน้าเว็บ "ส่ง" event ไปเซิร์ฟเวอร์ด้วย socket.emit(...)
//          และ "รอฟัง" event ที่เซิร์ฟเวอร์ส่งกลับมาด้วย socket.on(...)
//          (ฝั่งเซิร์ฟเวอร์อยู่ใน server.js ส่วน "แชทสด (Socket.IO)")
//
// ต้องโหลดไฟล์เหล่านี้ก่อนไฟล์นี้ (ใน livechat.html):
//   /socket.io/socket.io.js -> ให้ฟังก์ชัน io()
//   auth.js         -> okaeriGetMe()  (ดึงข้อมูลบัญชีที่ล็อกอินอยู่)
//   popup.js        -> showPopup(id)  (เปิดหน้าต่าง popup)
//   stickers.js     -> stickers       (รายการสติกเกอร์)
//   gift_catalog.js -> findGift, renderCups, renderTags, renderGiftSummary
//   piano.js        -> notes, base, keyboardNotes (เสียงเปียโน)
// =====================================================================

// เปิดการเชื่อมต่อ WebSocket ไปที่เซิร์ฟเวอร์ (เซิร์ฟเวอร์จะเกิด event "connection")
const socket = io();

// element หลักที่มีอยู่แล้วใน livechat.html
const chatbox = document.getElementById("chatbox");          // กล่องแชทใหญ่
const msgInput = document.getElementById("userMsg");         // ช่องพิมพ์ข้อความ
const sendBtn = document.getElementById("submitmsg");        // ปุ่มส่ง
const connectionText = document.getElementById("connection"); // ข้อความ Connected / Disconnected
const yourIdText = document.getElementById("your_id");       // แสดง socket id ของเรา

// ตัวแปรสถานะของหน้าแชท
let state = "setup";     // สถานะตอนนี้: setup (ยังไม่เริ่ม) | waiting (รอคู่) | chatting (คุยอยู่) | ended (จบแล้ว)
let myId = null;         // socket id ของเรา (ใช้เช็คว่าข้อความไหนเป็นของเรา)
let partner = null;      // โปรไฟล์ของคู่สนทนา (null = ยังไม่มีคู่)
let leavingByLink = false; // true = ผู้ใช้กดยืนยันออกผ่านลิงก์แล้ว -> ไม่ต้องเตือน beforeunload ซ้ำ

// =====================================================================
// 1) สร้างส่วนต่างๆ ในกล่องแชทด้วย JavaScript
// =====================================================================
// - chat_setup   : หน้าแรกก่อนเริ่ม มีปุ่ม "เริ่มหาคู่สนทนา"
// - chat_bar     : แถบสถานะด้านบน + ปุ่มออก / ปุ่มหาคู่ใหม่
// - chat_messages: พื้นที่แสดงข้อความ
chatbox.innerHTML = `
    <div id="chat_setup" class="chat_setup">
        <h2>ยินดีต้อนรับกลับค่ะ นายท่าน!</h2>
        <p id="chat_me"></p>
        <button type="button" id="chat_start">เริ่มหาคู่สนทนา</button>
    </div>
    <div id="chat_bar" class="chat_bar" style="display:none">
        <span id="chat_status"></span>
        <button type="button" id="chat_leave">ออกจากบทสนทนา</button>
        <button type="button" id="chat_next" style="display:none">หาคู่สนทนาใหม่</button>
    </div>
    <div id="chat_messages" class="chat_messages"></div>
`;

// เก็บ element ที่เพิ่งสร้างไว้ใช้ต่อ
const setupBox = document.getElementById("chat_setup");
const chatBar = document.getElementById("chat_bar");
const statusText = document.getElementById("chat_status");
const leaveBtn = document.getElementById("chat_leave");
const nextBtn = document.getElementById("chat_next");
const messagesBox = document.getElementById("chat_messages");

// =====================================================================
// 2) ข้อมูลของเรา (ที่จะส่งให้เซิร์ฟเวอร์ตอนหาคู่ และให้อีกฝ่ายเห็น)
// =====================================================================
// - ชื่อ + Drinks (favCup) มาจากบัญชีที่ล็อกอิน (GET /api/me ผ่าน okaeriGetMe)
// - Interests มาจาก GET /api/interests
// - Role มาจากปุ่ม Switch-Role ด้านบน (เก็บไว้ใน localStorage ชื่อ "userRole")
let myLoginName = "Guest", myCups = [], myInterests = [];

// รวมข้อมูลของเราเป็น object เดียว -> ส่งไปกับ event "find_partner"
function getMyProfile() {
    const role = localStorage.getItem("userRole") === "Maid" ? "Maid" : "Master";
    return { name: myLoginName, role, favCup: myCups, interests: myInterests };
}

// แสดงข้อความ "คุณจะเข้าแชทในชื่อ ... (โรล)" ในหน้า setup
function showMyInfo() {
    const me = getMyProfile();
    document.getElementById("chat_me").textContent = `คุณจะเข้าแชทในชื่อ ${me.name} (${me.role})`;
}

// ดึงข้อมูลบัญชีจากเซิร์ฟเวอร์ (ทำงานแบบ async เสร็จแล้วค่อยอัปเดตชื่อ)
okaeriGetMe().then(me => {
    if (!me) return;                               // ยังไม่ล็อกอิน -> ใช้ชื่อ Guest
    myLoginName = me.display_name || me.username;  // มีชื่อแสดงใช้ชื่อแสดง ไม่มีใช้ username
    myCups = me.favCup || [];
    showMyInfo();
});
// ดึง Interests ของเรา (ถ้าดึงไม่ได้ก็ใช้ค่าว่าง ไม่ให้หน้าพัง)
fetch("/api/interests").then(res => res.ok && res.json()).then(list => { myInterests = list || []; }).catch(() => {});

showMyInfo();

// =====================================================================
// 3) ฟังก์ชันแสดงผล
// =====================================================================

// เปลี่ยนสถานะ แล้วซ่อน/แสดงปุ่มให้ตรงกับสถานะนั้น
//   setup    -> โชว์กล่องเริ่มต้น ซ่อนแถบสถานะ
//   waiting  -> โชว์ปุ่ม "ออก"
//   chatting -> โชว์ปุ่ม "ออก" + เปิดช่องพิมพ์ + โชว์ Quick Phrases
//   ended    -> โชว์ปุ่ม "หาคู่สนทนาใหม่"
function setState(newState) {
    state = newState;
    setupBox.style.display = state === "setup" ? "block" : "none";
    chatBar.style.display = state === "setup" ? "none" : "flex";
    leaveBtn.style.display = state === "waiting" || state === "chatting" ? "inline-block" : "none";
    nextBtn.style.display = state === "ended" ? "inline-block" : "none";
    msgInput.disabled = state !== "chatting";                 // พิมพ์ได้เฉพาะตอนคุยอยู่
    quickBox.style.display = state === "chatting" ? "flex" : "none";
    updateSendButton();
}

// ปุ่มส่งกดได้เมื่อ: กำลังคุยอยู่ และ ช่องพิมพ์ไม่ว่าง
function updateSendButton() {
    sendBtn.disabled = state !== "chatting" || msgInput.value.trim() === "";
}

// แปลงเวลาแบบ ISO (ที่เซิร์ฟเวอร์ส่งมา) เป็น "ชั่วโมง:นาที" แบบไทย
function timeText(iso) {
    const d = new Date(iso);
    return d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
}

// ข้อความระบบ (ตัวกลาง สีจาง) เช่น "จับคู่สำเร็จ!", "xxx ออกจากบทสนทนาแล้ว"
function addSystemMessage(text) {
    const div = document.createElement("div");
    div.className = "chat_system";
    div.textContent = text;
    messagesBox.appendChild(div);
    messagesBox.scrollTop = messagesBox.scrollHeight;   // เลื่อนลงล่างสุดอัตโนมัติ
}

// เพิ่มฟองข้อความ 1 อัน
//   fromMe  = true ถ้าเป็นข้อความของเรา (อยู่ขวา class "me"), false = ของอีกฝ่าย (อยู่ซ้าย class "them")
//   name    = ชื่อคนส่ง
//   content = ข้อความ (string) หรือ element รูปสติกเกอร์
//   time    = เวลา ISO จากเซิร์ฟเวอร์
function addMessage(fromMe, name, content, time) {
    const row = document.createElement("div");
    row.className = "chat_row " + (fromMe ? "me" : "them");

    const bubble = document.createElement("div");
    bubble.className = "chat_bubble";

    const who = document.createElement("div");
    who.className = "chat_name";
    who.textContent = fromMe ? "คุณ" : name;
    bubble.appendChild(who);

    if (typeof content === "string") {
        const text = document.createElement("div");
        text.textContent = content;     // ใช้ textContent (ไม่ใช่ innerHTML) กันคนแทรกโค้ด HTML/สคริปต์ (XSS)
        bubble.appendChild(text);
    } else {
        bubble.appendChild(content);    // เป็นรูปสติกเกอร์ -> ใส่ element รูปลงไปเลย
    }

    const t = document.createElement("div");
    t.className = "chat_time";
    t.textContent = timeText(time);
    bubble.appendChild(t);

    row.appendChild(bubble);
    messagesBox.appendChild(row);
    messagesBox.scrollTop = messagesBox.scrollHeight;
}

// แปลงโรลเป็นข้อความที่แสดง (ป้องกันค่าแปลกๆ ให้เหลือแค่ Maid / Master)
function roleLabelOf(role) {
    return role === "Maid" ? "Maid" : "Master";
}

// =====================================================================
// 4) โปรไฟล์ของคู่สนทนา (การ์ดมุมซ้ายบน + popup View Profile)
// =====================================================================

// เติมเนื้อหาใน template ของ popup โปรไฟล์ (id="popup_pfp")
// popup.js จะ "คัดลอก innerHTML" ของ template นี้ไปแสดงตอนกด View Profile
// หน้าตาเหมือนการ์ด Profile ในหน้า myprofile.html (ใช้ class เดียวกัน CSS จะได้ตรงกัน)
function fillProfileTemplate(template, p) {
    template.innerHTML = `
        <h1 class="header_text_cen">Profile</h1>
        <img class="live_img_max" alt="">
        <div class="profile-username"></div>
        <div class="role-selection">
            <div class="card_heading">Role</div>
            <label class="role-option">
                <input type="radio" name="partner_role" checked disabled><span class="pfp_role"></span>
            </label>
        </div>
        <div class="details_container">
            <div class="cup-selection">
                <div class="card_heading">Drinks</div>
                <div class="pfp_cups"></div>
            </div> <hr>

            <div class="card_heading">Interests</div>
            <div class="interest-selection pfp_interests"></div>
            <hr>

            <div class="card_heading">Gifts</div>
            <div class="gift-summary pfp_gifts"></div>
        </div>
    `;
    // ใส่ข้อมูลจริงด้วย textContent / src (ไม่ต่อ string เข้า HTML) กันการแทรกโค้ด
    const img = template.querySelector("img");
    img.src = p.avatar;
    img.alt = p.name;
    template.querySelector(".profile-username").textContent = p.name;
    template.querySelector(".pfp_role").textContent = roleLabelOf(p.role);
    // ตัวช่วยจาก js/gift_catalog.js (ใช้ร่วมกับหน้า Profile)
    renderCups(template.querySelector(".pfp_cups"), p.favCup, "-");          // รูปแก้วที่ชอบ (Drinks)
    renderTags(template.querySelector(".pfp_interests"), p.interests, "-");  // แท็ก Interests
    renderGiftSummary(template.querySelector(".pfp_gifts"), p.gifts);        // สรุปของขวัญที่ให้/ได้รับ
}

// การ์ดมุมซ้ายบน (ปุ่ม View Profile) = โปรไฟล์ของ "คู่สนทนา"
// ก่อนจับคู่จะเป็นการ์ดเริ่มต้น "View Profile"
const cardImg = document.querySelector(".viewpfp_img");
const cardInfo = document.querySelector(".viewpfp_info");
const defaultCardImg = cardImg.getAttribute("src");   // จำรูปเริ่มต้นไว้ เผื่อต้องรีเซ็ต

// แสดงโปรไฟล์คู่สนทนา p (ถ้า p เป็น null = ไม่มีคู่ -> รีเซ็ตกลับเป็นการ์ดเริ่มต้น)
function showPartnerProfile(p) {
    const template = document.getElementById("popup_pfp");

    if (!p) {
        cardImg.src = defaultCardImg;
        cardInfo.innerHTML = "<b>View Profile</b>";
        template.innerHTML = '<h1 class="header_text_cen">Profile</h1><p>ยังไม่มีคู่สนทนา</p>';
        return;
    }

    // การ์ดเล็ก: รูป + ชื่อ (ตัวหนา) + โรล
    cardImg.src = p.avatar;
    cardInfo.innerHTML = "";
    const b = document.createElement("b");
    b.textContent = p.name;
    cardInfo.append(b, document.createElement("br"), document.createTextNode(roleLabelOf(p.role)));

    // popup ใหญ่: รายละเอียดเต็ม
    fillProfileTemplate(template, p);
}

// =====================================================================
// 5) Quick Phrases: ปุ่มข้อความสำเร็จรูป แยกตามโรลของเรา
// =====================================================================
const quickPhrases = {
    Maid: ["ยินดีต้อนรับกลับค่ะ นายท่าน", "วันนี้เหนื่อยไหมคะ", "พักผ่อนให้สบายนะคะ", "(⁠*⁠˘⁠︶⁠˘⁠*⁠)⁠.⁠｡⁠*⁠♡"],
    Master: ["กลับมาแล้ว", "ขอชาสักถ้วยได้ไหม", "ขอบคุณที่ดูแลนะ", "(⁠ ⁠◜⁠‿⁠◝⁠ ⁠)⁠♡"]
};

// สร้างแถวปุ่ม แล้ววางไว้เหนือช่องพิมพ์ข้อความ (.live_main .wrapper)
const quickBox = document.createElement("div");
quickBox.id = "quick_phrases";
quickBox.className = "quick_phrases";
document.querySelector(".live_main .wrapper").before(quickBox);

// สร้างปุ่มตามโรลปัจจุบัน (เรียกตอนจับคู่สำเร็จ เผื่อผู้ใช้เปลี่ยนโรลก่อนหาคู่)
// กดปุ่ม = ส่งข้อความนั้นทันที ผ่าน event "chat_message" เหมือนพิมพ์เอง
function showQuickPhrases() {
    quickBox.innerHTML = "";
    quickPhrases[getMyProfile().role].forEach(phrase => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "quick_btn";
        btn.textContent = phrase;
        btn.addEventListener("click", () => {
            if (state !== "chatting") return;
            socket.emit("chat_message", phrase);
        });
        quickBox.appendChild(btn);
    });
}

// =====================================================================
// 6) ปุ่มต่างๆ (ฝั่งที่ "ส่ง" event ไปเซิร์ฟเวอร์)
// =====================================================================

// ปุ่ม "เริ่มหาคู่สนทนา"
document.getElementById("chat_start").addEventListener("click", () => {
    findPartner();
});

// หาคู่: ล้างข้อความเก่า รีเซ็ตการ์ดโปรไฟล์ แล้วส่งข้อมูลของเราไปให้เซิร์ฟเวอร์
// เซิร์ฟเวอร์จะตอบกลับมาเป็น "waiting" (ยังไม่มีคู่) หรือ "matched" (เจอคู่แล้ว)
function findPartner() {
    messagesBox.innerHTML = "";
    partner = null;
    showPartnerProfile(null);
    socket.emit("find_partner", getMyProfile());
}

// ปุ่ม "ออกจากบทสนทนา": ถามยืนยันก่อน -> แจ้งเซิร์ฟเวอร์ด้วย "leave_chat"
// (เซิร์ฟเวอร์จะส่ง "partner_left" ไปบอกอีกฝ่าย)
leaveBtn.addEventListener("click", () => {
    if (!confirm("คุณต้องการออกจากบทสนทนาไหม?")) return;
    socket.emit("leave_chat");
    addSystemMessage("คุณออกจากบทสนทนาแล้ว");
    partner = null;
    setState("ended");
});

// ปุ่ม "หาคู่สนทนาใหม่" (โผล่ตอน state = ended)
nextBtn.addEventListener("click", findPartner);

// ส่งข้อความที่พิมพ์: ตัดช่องว่างหัวท้าย ถ้าว่างหรือไม่ได้คุยอยู่ก็ไม่ส่ง
// หมายเหตุ: ไม่ได้วาดฟองข้อความของเราเองตรงนี้ -> รอเซิร์ฟเวอร์ส่ง "chat_message" กลับมาทั้งห้อง
//          (รวมตัวเราด้วย) ทำให้ทั้งสองฝั่งเห็นข้อความ + เวลาตรงกัน
function sendMessage() {
    const text = msgInput.value.trim();
    if (!text || state !== "chatting") return;
    socket.emit("chat_message", text);
    msgInput.value = "";
    updateSendButton();
}

sendBtn.addEventListener("click", sendMessage);
msgInput.addEventListener("input", updateSendButton);   // พิมพ์ทุกตัว -> เช็คว่าปุ่มส่งกดได้ไหม
msgInput.addEventListener("keydown", e => {
    if (e.key === "Enter") sendMessage();               // กด Enter = ส่ง
});

// กดสติกเกอร์ในหน้าต่าง popup
// ใช้วิธี "event delegation": ดักคลิกที่ #popup ตัวเดียว แล้วดูว่าคลิกโดนรูป .sticker_img ไหม
// เหตุผล: popup.js คัดลอก innerHTML มาแสดง ทำให้ listener ที่ผูกกับรูปเดิมหายไป
// รูปแต่ละรูปมี data-id (จาก stickers.js) -> ส่งแค่เลข id ไปเซิร์ฟเวอร์
document.getElementById("popup").addEventListener("click", e => {
    const img = e.target.closest(".sticker_img");
    if (!img || !img.dataset.id || state !== "chatting") return;
    socket.emit("sticker", Number(img.dataset.id));
    document.getElementById("popup").style.display = "none";   // ปิด popup หลังเลือก
});

// =====================================================================
// 7) รับข้อมูลจากเซิร์ฟเวอร์ (socket.on)
// =====================================================================

// ถ้าผู้ใช้กด Switch-Role จากแท็บอื่น (localStorage เปลี่ยน) ให้ข้อความ "เข้าแชทในชื่อ..." อัปเดตตาม
window.addEventListener("storage", showMyInfo);

// เชื่อมต่อสำเร็จ
socket.on("connect", () => {
    connectionText.textContent = "Connected";
});

// การเชื่อมต่อหลุด (เช่น server ปิด / เน็ตหลุด) -> ถ้ากำลังคุยหรือรออยู่ให้จบบทสนทนา
socket.on("disconnect", () => {
    connectionText.textContent = "Disconnected";
    if (state === "chatting" || state === "waiting") {
        addSystemMessage("การเชื่อมต่อหลุด");
        setState("ended");
    }
});

// เซิร์ฟเวอร์บอก socket id ของเรา -> เก็บไว้เทียบว่าข้อความไหนเป็นของเรา
socket.on("your_id", id => {
    myId = id;
    yourIdText.textContent = id;
});

// ยังไม่มีคนโรลตรงข้ามออนไลน์ -> เราถูกใส่ในคิวรอ
socket.on("waiting", data => {
    setState("waiting");
    statusText.textContent = `กำลังหา ${data.lookingFor} ที่ออนไลน์อยู่...`;
    addSystemMessage("กำลังรอคู่สนทนา...");
});

// จับคู่สำเร็จ: p = โปรไฟล์ของอีกฝ่าย (ชื่อ, โรล, รูป, Drinks, Interests, Gifts)
socket.on("matched", p => {
    partner = p;
    showQuickPhrases();          // สร้างปุ่ม Quick Phrases ตามโรลของเรา
    setState("chatting");
    statusText.textContent = `กำลังคุยกับ ${p.name} (${roleLabelOf(p.role)})`;
    showPartnerProfile(p);       // อัปเดตการ์ด + popup โปรไฟล์
    addSystemMessage(`จับคู่สำเร็จ! คุณกำลังคุยกับ ${p.name}`);
    msgInput.focus();
});

// ได้รับข้อความ (ทั้งของเราและของอีกฝ่าย เพราะเซิร์ฟเวอร์ส่งให้ทั้งห้อง)
// m = { from: socket id คนส่ง, name, text, time }
// ถ้า m.from === myId แปลว่าเป็นข้อความของเรา -> แสดงฝั่งขวา
socket.on("chat_message", m => {
    addMessage(m.from === myId, m.name, m.text, m.time);
});

// ได้รับสติกเกอร์: เซิร์ฟเวอร์ส่งมาแค่ stickerId -> หารูปจาก stickers (stickers.js) แล้วสร้าง <img>
socket.on("sticker", m => {
    const s = stickers.find(st => st.id === m.stickerId);
    if (!s) return;              // id ไม่ถูกต้อง -> ไม่แสดง
    const img = document.createElement("img");
    img.src = s.image;
    img.alt = s.name;
    img.className = "chat_sticker";
    addMessage(m.from === myId, m.name, img, m.time);
});

// ยอดของขวัญของคู่สนทนาเปลี่ยน (หลังส่ง/ได้รับของขวัญ) -> วาดโปรไฟล์ใหม่ให้ตัวเลขอัปเดต
socket.on("partner_update", p => {
    if (state !== "chatting") return;
    partner = p;
    showPartnerProfile(p);
});

// อีกฝ่ายกดออก / ปิดแท็บ / เน็ตหลุด -> จบบทสนทนา โชว์ปุ่มหาคู่ใหม่
socket.on("partner_left", data => {
    addSystemMessage(`${data.name} ออกจากบทสนทนาแล้ว`);
    statusText.textContent = "คู่สนทนาออกไปแล้ว";
    partner = null;
    setState("ended");
});

// =====================================================================
// 8) เปียโน: ให้อีกฝ่ายได้ยินโน้ตที่เรากด
// =====================================================================
// ใช้ notes (ชื่อไฟล์เสียง 13 โน้ต), base (โฟลเดอร์เสียง), keyboardNotes (ปุ่มคีย์บอร์ด -> index)
// จาก piano.js ของเพื่อน  (piano.js เล่นเสียงฝั่งเราอยู่แล้ว ไฟล์นี้แค่ "ส่งต่อ" ให้อีกฝ่าย)

// เช็คว่าตอนนี้ popup เปียโนเปิดอยู่ไหม
function pianoIsOpen() {
    return document.getElementById("popup").style.display === "block"
        && document.querySelector("#popup_content .piano_container");
}

// ส่งเลขโน้ต (0-12) ไปเซิร์ฟเวอร์ เฉพาะตอนกำลังคุยอยู่
function sendPianoNote(index) {
    if (state === "chatting") socket.emit("piano_note", index);
}

// คลิกคีย์ในหน้าต่างเปียโน -> หาว่าเป็นคีย์ลำดับที่เท่าไหร่ในแถว (index) แล้วส่ง
document.addEventListener("click", e => {
    const key = e.target.closest("#popup_content .key");
    if (!key) return;
    sendPianoNote(Array.from(key.parentElement.children).indexOf(key));
});

// กดคีย์บอร์ดตอนเปิดเปียโนอยู่
// - e.repeat: ไม่นับตอนกดค้าง (ไม่งั้นส่งรัวๆ)
// - ไม่นับตอนพิมพ์ในช่องแชท (input / textarea)
document.addEventListener("keydown", e => {
    if (e.repeat || !pianoIsOpen()) return;
    if (e.target.closest && e.target.closest("input, textarea")) return;
    const index = keyboardNotes[e.key.toLowerCase()];
    if (index !== undefined) sendPianoNote(index);
});

// อีกฝ่ายกดเปียโน: เล่นเสียงโน้ตนั้น + ไฮไลต์คีย์ 0.2 วินาที (ถ้าเราเปิดเปียโนอยู่)
// (เซิร์ฟเวอร์ใช้ socket.to(...) จึงส่งให้อีกฝ่ายเท่านั้น เราจะไม่ได้ยินเสียงตัวเองซ้ำ)
socket.on("piano_note", data => {
    new Audio(base + notes[data.index]).play();

    const container = document.querySelector("#popup_content .piano_container");
    const key = container && container.children[data.index];
    if (key) {
        key.classList.add("pressed");
        setTimeout(() => key.classList.remove("pressed"), 200);
    }
});

// =====================================================================
// 9) Serve: ส่งของขวัญ (เครื่องดื่ม) ให้อีกฝ่าย
// =====================================================================
// ปุ่มของขวัญมี data-gift-id (จาก serve_tea.js) ข้อมูลชื่อ/รูป/คำอธิบายอยู่ใน GIFT_CATALOG (gift_catalog.js)

// สร้าง template หน้าต่าง "ได้รับของขวัญ" (ซ่อนไว้ ให้ popup.js คัดลอกไปแสดง)
// class gift_received_card ใช้ใน chat.css เพื่อซ่อนปุ่ม X ของหน้าต่างนี้
const giftTemplate = document.createElement("div");
giftTemplate.id = "popup_gift_received";
giftTemplate.className = "popup_card popup_style gift_received_card";
giftTemplate.style.display = "none";
document.getElementById("popup_serve").after(giftTemplate);

// ฝั่งผู้ส่ง: กดปุ่มของขวัญใน popup Serve (ใช้ event delegation เหมือนสติกเกอร์)
document.getElementById("popup").addEventListener("click", e => {
    const btn = e.target.closest("#popup_content .gift_button");
    if (!btn || !btn.dataset.giftId || state !== "chatting") return;

    const gift = findGift(Number(btn.dataset.giftId));   // หาข้อมูลของขวัญจาก id
    if (!gift) return;
    socket.emit("gift", gift.id);                         // ส่งแค่ id ไปเซิร์ฟเวอร์ (เซิร์ฟเวอร์บันทึกลงตาราง gifts)
    document.getElementById("popup").style.display = "none";
    addSystemMessage(`คุณส่ง ${gift.name} ให้ ${partner ? partner.name : "คู่สนทนา"} แล้ว`);
});

// ฝั่งผู้รับ: เซิร์ฟเวอร์ส่ง { giftId, name, time } มา -> เปิดหน้าต่างได้รับของขวัญ
socket.on("gift", data => {
    const gift = findGift(data.giftId);
    if (!gift) return;

    // เติมเนื้อหาใน template (ใช้ textContent กันการแทรกโค้ด)
    giftTemplate.innerHTML = `
        <h2 class="header_text_cen">ได้รับของขวัญ!</h2>
        <img class="gift_image" alt="">
        <p class="gift_from"></p>
        <p class="gift_desc"></p>
    `;
    const img = giftTemplate.querySelector("img");
    img.src = gift.image;
    img.alt = gift.name;
    giftTemplate.querySelector(".gift_from").textContent = `${data.name} ส่ง ${gift.name} ให้คุณ`;
    giftTemplate.querySelector(".gift_desc").textContent = gift.description;

    showPopup("popup_gift_received");   // showPopup มาจาก popup.js
    addSystemMessage(`${data.name} ส่ง ${gift.name} ให้คุณ`);

    // ปิดหน้าต่างได้รับของขวัญเองอัตโนมัติหลัง 3 วินาที (3000 มิลลิวินาที)
    setTimeout(() => {
        document.getElementById("popup").style.display = "none";
    }, 3000);
});

// =====================================================================
// 10) ข้อ 8: เตือนก่อนออกจากหน้าระหว่างคุย
// =====================================================================

// อยู่ในบทสนทนาไหม (คุยอยู่ หรือ กำลังรอคู่)
function inConversation() {
    return state === "chatting" || state === "waiting";
}

// กดลิงก์ในหน้า (navbar ฯลฯ) -> ถามยืนยันก่อน
//   ตกลง  -> แจ้งเซิร์ฟเวอร์ "leave_chat" แล้วปล่อยให้ลิงก์ทำงาน (ไปหน้าใหม่)
//   ยกเลิก -> e.preventDefault() หยุดไม่ให้เปลี่ยนหน้า
// พารามิเตอร์ตัวสุดท้าย true = ดักแบบ capture (ทำงานก่อน listener อื่นของลิงก์)
document.addEventListener("click", e => {
    const link = e.target.closest("a[href]");
    if (!link || !inConversation()) return;
    if (link.hasAttribute("onclick")) return;           // ปุ่ม LOG-OUT มี confirm ของตัวเองอยู่แล้ว
    if (link.getAttribute("href").startsWith("#")) return; // ลิงก์ภายในหน้า (#) ไม่ได้ออกจากหน้า

    if (confirm("คุณต้องการออกจากบทสนทนาไหม?")) {
        leavingByLink = true;
        socket.emit("leave_chat");
    } else {
        e.preventDefault();
    }
}, true);

// ปิดแท็บ / กด back / refresh: เบราว์เซอร์จะขึ้นข้อความเตือนมาตรฐานของตัวเอง
// (เบราว์เซอร์ไม่อนุญาตให้เขียนข้อความเองแล้ว) ถ้าผู้ใช้ยืนยันออก socket จะหลุด
// -> เซิร์ฟเวอร์เกิด "disconnect" -> แจ้งอีกฝ่ายด้วย "partner_left" ให้อัตโนมัติ
window.addEventListener("beforeunload", e => {
    if (inConversation() && !leavingByLink) {
        e.preventDefault();
        e.returnValue = "";
    }
});

// เริ่มต้นหน้าที่สถานะ setup
setState("setup");
