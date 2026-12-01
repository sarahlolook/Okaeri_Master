// Okaeri Master! - Live Chat (ฝั่งหน้าเว็บ)
// ข้อ 6: สุ่มจับคู่ผู้ใช้คนละโรล + ดูโปรไฟล์อีกฝ่าย
// ข้อ 7: คุยกันได้ (ข้อความ + สติกเกอร์)
// ข้อ 8: กดลิงก์ไปหน้าอื่นระหว่างคุย -> ถามก่อนว่าจะออกจากบทสนทนาไหม
//
// ตอนนี้ยังไม่มีระบบล็อกอิน: ชื่อจาก localStorage "username" (หรือ Guest ชั่วคราว) + โรลจากปุ่ม Switch-Role
// พอทำล็อกอินเสร็จ ให้เปลี่ยน getMyProfile() ไปดึงจาก session แทน

const socket = io();

const chatbox = document.getElementById("chatbox");
const msgInput = document.getElementById("userMsg");
const sendBtn = document.getElementById("submitmsg");
const connectionText = document.getElementById("connection");
const yourIdText = document.getElementById("your_id");

let state = "setup";     // setup | waiting | chatting | ended
let myId = null;
let partner = null;
let leavingByLink = false;

// ---------- สร้างส่วนต่างๆ ในกล่องแชท ----------
chatbox.innerHTML = `
    <div id="chat_setup" class="chat_setup">
        <h2>ยินดีต้อนรับกลับค่ะ นายท่าน!</h2>
        <p id="chat_me"></p>
        <button type="button" id="chat_start">เริ่มหาคู่สนทนา</button>
    </div>
    <div id="chat_bar" class="chat_bar" style="display:none">
        <span id="chat_status"></span>
        <button type="button" id="chat_partner_btn" style="display:none">ดูโปรไฟล์คู่สนทนา</button>
        <button type="button" id="chat_leave">ออกจากบทสนทนา</button>
        <button type="button" id="chat_next" style="display:none">หาคู่สนทนาใหม่</button>
    </div>
    <div id="chat_messages" class="chat_messages"></div>
`;

const setupBox = document.getElementById("chat_setup");
const chatBar = document.getElementById("chat_bar");
const statusText = document.getElementById("chat_status");
const leaveBtn = document.getElementById("chat_leave");
const nextBtn = document.getElementById("chat_next");
const messagesBox = document.getElementById("chat_messages");
// ชื่อ: ตอนนี้ยังไม่มีล็อกอิน ใช้ localStorage "username" ถ้ามี (ไว้ให้หน้าแก้โปรไฟล์บันทึก)
//       ถ้ายังไม่มี ตั้งชื่อ Guest-xxxx ให้ชั่วคราว
// โรล: ใช้ค่าจากปุ่ม Switch-Role ด้านบน (localStorage "userRole")
// พอทำล็อกอินเสร็จ ให้แก้ฟังก์ชันนี้ไปดึงจาก session แทน
function getMyProfile() {
    let name = localStorage.getItem("username");
    if (!name) {
        name = sessionStorage.getItem("guestName") || "Guest-" + Math.floor(1000 + Math.random() * 9000);
        sessionStorage.setItem("guestName", name);
    }
    const role = localStorage.getItem("userRole") === "Maid" ? "Maid" : "Master";
    return { name, role };
}

function showMyInfo() {
    const me = getMyProfile();
    const roleLabel = me.role === "Maid" ? "Maid/Butler" : "Master/Mistress";
    document.getElementById("chat_me").textContent = `คุณจะเข้าแชทในชื่อ ${me.name} (${roleLabel})`;
}
showMyInfo();

// ---------- แสดงผล ----------
function setState(newState) {
    state = newState;
    setupBox.style.display = state === "setup" ? "block" : "none";
    chatBar.style.display = state === "setup" ? "none" : "flex";
    leaveBtn.style.display = state === "waiting" || state === "chatting" ? "inline-block" : "none";
    nextBtn.style.display = state === "ended" ? "inline-block" : "none";
    msgInput.disabled = state !== "chatting";
    quickBox.style.display = state === "chatting" ? "flex" : "none";
    if (state !== "chatting") partnerBtn.style.display = "none";
    updateSendButton();
}

function updateSendButton() {
    sendBtn.disabled = state !== "chatting" || msgInput.value.trim() === "";
}

function timeText(iso) {
    const d = new Date(iso);
    return d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
}

function addSystemMessage(text) {
    const div = document.createElement("div");
    div.className = "chat_system";
    div.textContent = text;
    messagesBox.appendChild(div);
    messagesBox.scrollTop = messagesBox.scrollHeight;
}

// content = ข้อความ (string) หรือ element รูปสติกเกอร์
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
        text.textContent = content;     // textContent กันการแทรกโค้ด HTML
        bubble.appendChild(text);
    } else {
        bubble.appendChild(content);
    }

    const t = document.createElement("div");
    t.className = "chat_time";
    t.textContent = timeText(time);
    bubble.appendChild(t);

    row.appendChild(bubble);
    messagesBox.appendChild(row);
    messagesBox.scrollTop = messagesBox.scrollHeight;
}

function roleLabelOf(role) {
    return role === "Maid" ? "Maid/Butler" : "Master/Mistress";
}
function avatarOf(role) {
    return role === "Maid" ? "../images/maid.png" : "../images/master.png";
}

// เติมเนื้อหา popup โปรไฟล์ (popup.js จะคัดลอก innerHTML ของ template ไปแสดง)
function fillProfileTemplate(template, p) {
    template.innerHTML = "";
    const h1 = document.createElement("h1");
    h1.className = "header_text_cen";
    h1.textContent = "Profile";
    const img = document.createElement("img");
    img.src = p.avatar;
    img.className = "viewpfp_img_max";
    img.alt = p.name;
    const nameP = document.createElement("p");
    const b = document.createElement("b");
    b.textContent = p.name;
    nameP.appendChild(b);
    const roleP = document.createElement("p");
    roleP.textContent = "บทบาท: " + roleLabelOf(p.role);
    template.append(h1, img, nameP, roleP);
}

// การ์ดมุมซ้ายบน = โปรไฟล์ของ "เรา" เสมอ
const myTemplate = document.createElement("div");
myTemplate.id = "popup_me";
myTemplate.className = "popup_card popup_style";
myTemplate.style.display = "none";
document.getElementById("popup_pfp").after(myTemplate);
document.querySelector(".viewpfp_card").dataset.popup = "popup_me";

function showMyCard() {
    const me = getMyProfile();
    const p = { name: me.name, role: me.role, avatar: avatarOf(me.role) };

    document.querySelector(".viewpfp_img").src = p.avatar;
    const info = document.querySelector(".viewpfp_info");
    info.innerHTML = "";
    const b = document.createElement("b");
    b.textContent = p.name;
    info.append(b, document.createElement("br"), document.createTextNode(roleLabelOf(p.role)));

    fillProfileTemplate(myTemplate, p);
}

// โปรไฟล์คู่สนทนา: เปิดจากปุ่ม "ดูโปรไฟล์ ..." ในแถบบนของกล่องแชท
const partnerBtn = document.getElementById("chat_partner_btn");
function showPartnerProfile(p) {
    const template = document.getElementById("popup_pfp");
    if (!p) {
        template.innerHTML = "";
        partnerBtn.style.display = "none";
        return;
    }
    fillProfileTemplate(template, p);
    partnerBtn.textContent = "ดูโปรไฟล์ " + p.name;
    partnerBtn.style.display = "inline-block";
}
partnerBtn.addEventListener("click", () => showPopup("popup_pfp"));   // showPopup มาจาก popup.js

showMyCard();

// ---------- Quick Phrases: ข้อความสำเร็จรูปแยกตามโรล ----------
const quickPhrases = {
    Maid: ["ยินดีต้อนรับกลับค่ะ นายท่าน", "วันนี้เหนื่อยไหมคะ", "พักผ่อนให้สบายนะคะ"],
    Master: ["กลับมาแล้ว", "ขอชาสักถ้วยได้ไหม", "ขอบคุณที่ดูแลนะ"]
};

// วางแถวปุ่มไว้เหนือช่องพิมพ์ข้อความ
const quickBox = document.createElement("div");
quickBox.id = "quick_phrases";
quickBox.className = "quick_phrases";
document.querySelector(".live_main .wrapper").before(quickBox);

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

// ---------- ปุ่มต่างๆ ----------
document.getElementById("chat_start").addEventListener("click", () => {
    findPartner();
});

function findPartner() {
    messagesBox.innerHTML = "";
    partner = null;
    showPartnerProfile(null);
    socket.emit("find_partner", getMyProfile());
}

leaveBtn.addEventListener("click", () => {
    if (!confirm("คุณต้องการออกจากบทสนทนาไหม?")) return;
    socket.emit("leave_chat");
    addSystemMessage("คุณออกจากบทสนทนาแล้ว");
    partner = null;
    setState("ended");
});

nextBtn.addEventListener("click", findPartner);

function sendMessage() {
    const text = msgInput.value.trim();
    if (!text || state !== "chatting") return;
    socket.emit("chat_message", text);
    msgInput.value = "";
    updateSendButton();
}

sendBtn.addEventListener("click", sendMessage);
msgInput.addEventListener("input", updateSendButton);
msgInput.addEventListener("keydown", e => {
    if (e.key === "Enter") sendMessage();
});

// stickers.js / popup.js เรียกฟังก์ชันนี้ตอนกดสติกเกอร์
function sendSticker(stickerId) {
    if (state !== "chatting") return;
    socket.emit("sticker", stickerId);
    document.getElementById("popup").style.display = "none";
}

// popup.js คัดลอก HTML ของสติกเกอร์ไปใส่ popup ทำให้ onclick เดิมหายไป
// จึงใส่ data-id ไว้ แล้วดักคลิกจากกล่อง popup แทน
document.querySelectorAll("#sticker_list .sticker_img").forEach((img, i) => {
    img.dataset.id = stickers[i].id;
});
document.getElementById("popup").addEventListener("click", e => {
    const img = e.target.closest(".sticker_img");
    if (img && img.dataset.id) sendSticker(Number(img.dataset.id));
});

// ---------- รับข้อมูลจากเซิร์ฟเวอร์ ----------
// ถ้าผู้ใช้กด Switch-Role จากแท็บอื่น ให้ข้อความอัปเดตตาม
window.addEventListener("storage", () => { showMyInfo(); showMyCard(); });

socket.on("connect", () => {
    connectionText.textContent = "Connected";
});

socket.on("disconnect", () => {
    connectionText.textContent = "Disconnected";
    if (state === "chatting" || state === "waiting") {
        addSystemMessage("การเชื่อมต่อหลุด");
        setState("ended");
    }
});

socket.on("your_id", id => {
    myId = id;
    yourIdText.textContent = id;
});

socket.on("waiting", data => {
    setState("waiting");
    statusText.textContent = `กำลังหา ${data.lookingFor} ที่ออนไลน์อยู่...`;
    addSystemMessage("กำลังรอคู่สนทนา...");
});

socket.on("matched", p => {
    partner = p;
    showQuickPhrases();
    setState("chatting");
    statusText.textContent = `กำลังคุยกับ ${p.name} (${roleLabelOf(p.role)})`;
    showPartnerProfile(p);
    addSystemMessage(`จับคู่สำเร็จ! คุณกำลังคุยกับ ${p.name}`);
    msgInput.focus();
});

socket.on("chat_message", m => {
    addMessage(m.from === myId, m.name, m.text, m.time);
});

socket.on("sticker", m => {
    const s = stickers.find(st => st.id === m.stickerId);
    if (!s) return;
    const img = document.createElement("img");
    img.src = s.image;
    img.alt = s.name;
    img.className = "chat_sticker";
    addMessage(m.from === myId, m.name, img, m.time);
});

socket.on("partner_left", data => {
    addSystemMessage(`${data.name} ออกจากบทสนทนาแล้ว`);
    statusText.textContent = "คู่สนทนาออกไปแล้ว";
    partner = null;
    setState("ended");
});

// ---------- เปียโน: ให้อีกฝ่ายได้ยินโน้ตที่เรากด ----------
// ใช้ notes, base, keyboardNotes จาก piano.js ของเพื่อน
function pianoIsOpen() {
    return document.getElementById("popup").style.display === "block"
        && document.querySelector("#popup_content .piano_container");
}

function sendPianoNote(index) {
    if (state === "chatting") socket.emit("piano_note", index);
}

// คลิกคีย์ในหน้าต่างเปียโน
document.addEventListener("click", e => {
    const key = e.target.closest("#popup_content .key");
    if (!key) return;
    sendPianoNote(Array.from(key.parentElement.children).indexOf(key));
});

// กดคีย์บอร์ดตอนเปิดเปียโนอยู่ (ไม่นับตอนพิมพ์ในช่องแชท และไม่นับตอนกดค้าง)
document.addEventListener("keydown", e => {
    if (e.repeat || !pianoIsOpen()) return;
    if (e.target.closest && e.target.closest("input, textarea")) return;
    const index = keyboardNotes[e.key.toLowerCase()];
    if (index !== undefined) sendPianoNote(index);
});

// อีกฝ่ายกดเปียโน: เล่นเสียง + ไฮไลต์คีย์ถ้าเราเปิดเปียโนอยู่
socket.on("piano_note", data => {
    new Audio(base + notes[data.index]).play();

    const container = document.querySelector("#popup_content .piano_container");
    const key = container && container.children[data.index];
    if (key) {
        key.classList.add("pressed");
        setTimeout(() => key.classList.remove("pressed"), 200);
    }
});

// ---------- ข้อ 8: เตือนก่อนออกจากหน้า ----------
function inConversation() {
    return state === "chatting" || state === "waiting";
}

// กดลิงก์ในหน้า (navbar ฯลฯ)
document.addEventListener("click", e => {
    const link = e.target.closest("a[href]");
    if (!link || !inConversation()) return;
    if (link.hasAttribute("onclick")) return;           // ปุ่ม LOG-OUT มี confirm ของตัวเองอยู่แล้ว
    if (link.getAttribute("href").startsWith("#")) return;

    if (confirm("คุณต้องการออกจากบทสนทนาไหม?")) {
        leavingByLink = true;
        socket.emit("leave_chat");
    } else {
        e.preventDefault();
    }
}, true);

// ปิดแท็บ / กด back / refresh: เบราว์เซอร์จะขึ้นข้อความเตือนมาตรฐานของตัวเอง
window.addEventListener("beforeunload", e => {
    if (inConversation() && !leavingByLink) {
        e.preventDefault();
        e.returnValue = "";
    }
});

setState("setup");
