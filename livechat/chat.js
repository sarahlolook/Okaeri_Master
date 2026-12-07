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
// ชื่อ: มาจากบัญชีที่ login อยู่ (display_name ที่ตั้งใน Edit Profile) ดึงมาครั้งเดียวตอนเปิดหน้าแล้ว cache ไว้
// โรล: ใช้ค่าจากปุ่ม Switch-Role ด้านบน (localStorage "userRole")
let myLoginName = "Guest"; // ค่าตั้งต้น ระหว่างรอ fetch /api/me
let myInterests = [];      // จาก /api/interests (ส่งให้อีกฝ่ายเห็นในโปรไฟล์)
let myCups = [];           // Drinks จาก /api/me
function getMyProfile() {
    const role = localStorage.getItem("userRole") === "Maid" ? "Maid" : "Master";
    // Drinks: จาก Edit Profile (session ของบัญชี) เช่น ["cup1","cup3"]
    return { name: myLoginName, role, favCup: myCups, interests: myInterests };
}

// ดึง Interest ของบัญชีไว้ส่งตอนหาคู่
(async () => {
    try {
        const res = await fetch("/api/interests");
        if (res.ok) myInterests = await res.json();
    } catch (e) { /* ไม่มี interest ก็แชทได้ */ }
})();

function showMyInfo() {
    const me = getMyProfile();
    const roleLabel = me.role === "Maid" ? "Maid" : "Master";
    document.getElementById("chat_me").textContent = `คุณจะเข้าแชทในชื่อ ${me.name} (${roleLabel})`;
}

// ดึงชื่อจาก session (auth.js ต้องโหลดมาก่อนหน้านี้ใน livechat.html)
(async () => {
    const me = await window.okaeriGetMe();
    if (me) {
        myLoginName = me.display_name || me.username;
        myCups = me.favCup || [];
        showMyInfo();
    }
})();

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
    return role === "Maid" ? "Maid" : "Master";
}

// เติมเนื้อหา popup โปรไฟล์ (popup.js จะคัดลอก innerHTML ของ template ไปแสดง)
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
    // ใส่ข้อมูลด้วย textContent กันการแทรกโค้ด HTML
    const img = template.querySelector("img");
    img.src = p.avatar;
    img.alt = p.name;
    template.querySelector(".profile-username").textContent = p.name;
    template.querySelector(".pfp_role").textContent = roleLabelOf(p.role);
    // Drinks: แสดงเป็นรูปแก้วเหมือนหน้า Profile
    const cupImages = {
        cup1: "../images/drinks/drink_icon.png",
        cup2: "../images/drinks/drink2_icon.png",
        cup3: "../images/drinks/drink3_icon.png"
    };
    const cupBox = template.querySelector(".pfp_cups");
    (p.favCup || []).forEach(cup => {
        if (!cupImages[cup]) return;
        const label = document.createElement("label");
        label.className = "cup-option";
        const cupImg = document.createElement("img");
        cupImg.src = cupImages[cup];
        cupImg.className = "cup_icon";
        cupImg.alt = cup;
        label.appendChild(cupImg);
        cupBox.appendChild(label);
    });
    if (!p.favCup || p.favCup.length === 0) cupBox.textContent = "-";

    const box = template.querySelector(".pfp_interests");
    (p.interests || []).forEach(interest => {
        const span = document.createElement("span");
        span.className = "interest-option";
        span.textContent = interest;
        box.appendChild(span);
    });
    if (!p.interests || p.interests.length === 0) box.textContent = "-";

    renderGiftSummary(template.querySelector(".pfp_gifts"), p.gifts);   // จาก js/gift_catalog.js
}

// การ์ดมุมซ้ายบน (ปุ่ม View Profile) = โปรไฟล์ของคู่สนทนา
// ก่อนจับคู่จะเป็นการ์ดเริ่มต้น "View Profile"
const cardImg = document.querySelector(".viewpfp_img");
const cardInfo = document.querySelector(".viewpfp_info");
const defaultCardImg = cardImg.getAttribute("src");

function showPartnerProfile(p) {
    const template = document.getElementById("popup_pfp");

    if (!p) {
        cardImg.src = defaultCardImg;
        cardInfo.innerHTML = "<b>View Profile</b>";
        template.innerHTML = '<h1 class="header_text_cen">Profile</h1><p>ยังไม่มีคู่สนทนา</p>';
        return;
    }

    cardImg.src = p.avatar;
    cardInfo.innerHTML = "";
    const b = document.createElement("b");
    b.textContent = p.name;
    cardInfo.append(b, document.createElement("br"), document.createTextNode(roleLabelOf(p.role)));

    fillProfileTemplate(template, p);
}

// ---------- Quick Phrases: ข้อความสำเร็จรูปแยกตามโรล ----------
const quickPhrases = {
    Maid: ["ยินดีต้อนรับกลับค่ะ นายท่าน", "วันนี้เหนื่อยไหมคะ", "พักผ่อนให้สบายนะคะ", "(⁠*⁠˘⁠︶⁠˘⁠*⁠)⁠.⁠｡⁠*⁠♡"],
    Master: ["กลับมาแล้ว", "ขอชาสักถ้วยได้ไหม", "ขอบคุณที่ดูแลนะ", "(⁠ ⁠◜⁠‿⁠◝⁠ ⁠)⁠♡"]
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
window.addEventListener("storage", showMyInfo);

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

// ยอดของขวัญของคู่สนทนาเปลี่ยน (หลังส่ง/ได้รับของขวัญ)
socket.on("partner_update", p => {
    if (state !== "chatting") return;
    partner = p;
    showPartnerProfile(p);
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

// ---------- Serve: ส่งของขวัญให้อีกฝ่าย ----------
// ใช้ gifts จาก serve_tea.js ของเพื่อน
// popup.js คัดลอก HTML ไปแสดง ทำให้ click เดิมของปุ่มหายไป จึงใส่ data-gift-id ไว้แล้วดักคลิกจาก popup แทน
document.querySelectorAll("#gift_list .gift_button").forEach((btn, i) => {
    btn.dataset.giftId = gifts[i].id;
});

// หน้าต่าง "ได้รับของขวัญ" (template ซ่อนไว้ ให้ popup.js คัดลอกไปแสดง)
const giftTemplate = document.createElement("div");
giftTemplate.id = "popup_gift_received";
giftTemplate.className = "popup_card popup_style";
giftTemplate.style.display = "none";
document.getElementById("popup_serve").after(giftTemplate);

function findGift(id) {
    return gifts.find(g => g.id === id);
}

document.getElementById("popup").addEventListener("click", e => {
    const btn = e.target.closest("#popup_content .gift_button");
    if (!btn || !btn.dataset.giftId || state !== "chatting") return;

    const gift = findGift(Number(btn.dataset.giftId));
    if (!gift) return;
    socket.emit("gift", gift.id);
    document.getElementById("popup").style.display = "none";
    addSystemMessage(`คุณส่ง ${gift.name} ให้ ${partner ? partner.name : "คู่สนทนา"} แล้ว`);
});

socket.on("gift", data => {
    const gift = findGift(data.giftId);
    if (!gift) return;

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
