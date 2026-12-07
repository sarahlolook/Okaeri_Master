// ของขวัญ/แก้วเครื่องดื่ม + ตัวช่วยแสดงโปรไฟล์ (ใช้ในหน้า Profile, หน้าแชท และปุ่ม Serve)
// แก้รายการของขวัญที่นี่ที่เดียว (id ต้องอยู่ระหว่าง 1-50 ตามที่ server รับ)
const GIFT_CATALOG = [
    { id: 1, name: "Welcome Drink", image: "../images/drinks/drink_icon.png", description: "A warm cup of tea!" },
    { id: 2, name: "Hot Camomile", image: "../images/drinks/drink2_icon.png", description: "A lovely bouquet of flowers!" },
    { id: 3, name: "Star Cup", image: "../images/drinks/drink3_icon.png", description: "A sweet treat for you!" }
];
const findGift = id => GIFT_CATALOG.find(g => g.id === id);

// Drinks ที่เลือกใน Edit Profile: "cup1" = ของขวัญ id 1 (รูปเดียวกัน)
function renderCups(container, cups, emptyText = "") {
    container.innerHTML = "";
    (cups || []).forEach(cup => {
        const gift = findGift(Number(String(cup).replace("cup", "")));
        if (!gift) return;
        const label = document.createElement("label");
        label.className = "cup-option";
        const img = document.createElement("img");
        img.src = gift.image;
        img.className = "cup_icon";
        img.alt = cup;
        label.appendChild(img);
        container.appendChild(label);
    });
    if (!container.children.length) container.textContent = emptyText;
}

// Interests เป็นป้ายเล็กๆ
function renderTags(container, list, emptyText = "") {
    container.innerHTML = "";
    (list || []).forEach(text => {
        const span = document.createElement("span");
        span.className = "interest-option";
        span.textContent = text;
        container.appendChild(span);
    });
    if (!container.children.length) container.textContent = emptyText;
}

// ประวัติของขวัญ: summary = { given: { "1": 3 }, received: { "2": 1 } }
function renderGiftSummary(container, summary) {
    container.innerHTML = "";
    const given = (summary && summary.given) || {};
    const received = (summary && summary.received) || {};
    let totalGiven = 0, totalReceived = 0;

    GIFT_CATALOG.forEach(gift => {
        const g = given[gift.id] || 0, r = received[gift.id] || 0;
        totalGiven += g;
        totalReceived += r;
        if (!g && !r) return;

        const row = document.createElement("div");
        row.className = "gift-row";
        const img = document.createElement("img");
        img.src = gift.image;
        img.alt = img.title = gift.name;
        img.className = "gift-row-icon";
        const text = document.createElement("span");
        text.textContent = `ให้ ${g} · ได้รับ ${r}`;
        row.append(img, text);
        container.appendChild(row);
    });

    if (!totalGiven && !totalReceived) {
        container.textContent = "ยังไม่มีของขวัญ";
        return container.classList.add("no-gifts");
    }
    const total = document.createElement("div");
    total.className = "gift-total";
    total.textContent = `รวม: ให้ไป ${totalGiven} ชิ้น · ได้รับ ${totalReceived} ชิ้น`;
    container.appendChild(total);
}
