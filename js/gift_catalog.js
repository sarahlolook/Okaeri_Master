// =====================================================================
// gift_catalog.js - รายการของขวัญ/แก้วเครื่องดื่ม + ตัวช่วยแสดงโปรไฟล์
// ใช้ร่วมกันหลายหน้า: หน้า Profile (myprofile.js), หน้าแชท (chat.js) และปุ่ม Serve
// เหตุผลที่แยกไฟล์: ข้อมูลของขวัญอยู่ที่เดียว แก้ที่นี่แล้วทุกหน้าเปลี่ยนตาม (ไม่ต้องก็อปโค้ดซ้ำ)
// แก้รายการของขวัญที่นี่ที่เดียว (id ต้องอยู่ระหว่าง 1-50 ตามที่ server รับ)
// =====================================================================

// รายการของขวัญ: id (ส่งไป server / เก็บใน DB), ชื่อ, รูป, คำอธิบาย (โชว์ในหน้าต่างได้รับของขวัญ)
const GIFT_CATALOG = [
    { id: 1, name: "Welcome Drink", image: "../images/drinks/drink_icon.png", description: "A warm cup of tea!" },
    { id: 2, name: "Hot Camomile", image: "../images/drinks/drink2_icon.png", description: "A lovely bouquet of flowers!" },
    { id: 3, name: "Star Cup", image: "../images/drinks/drink3_icon.png", description: "A sweet treat for you!" }
];
// หาของขวัญจาก id (ไม่เจอ = undefined) ใช้ใน chat.js ทั้งตอนส่งและตอนรับของขวัญ
const findGift = id => GIFT_CATALOG.find(g => g.id === id);

// แสดงรูปแก้ว Drinks ที่ผู้ใช้เลือกใน Edit Profile ลงใน container
//   cups      = เช่น ["cup1","cup3"]  -> ตัด "cup" ออกเหลือเลข 1, 3 แล้วหารูปจาก GIFT_CATALOG
//               ("cup1" = ของขวัญ id 1 ใช้รูปเดียวกัน)
//   emptyText = ข้อความที่โชว์ถ้าไม่มีแก้วเลย (เช่น "-")
function renderCups(container, cups, emptyText = "") {
    container.innerHTML = "";
    (cups || []).forEach(cup => {
        const gift = findGift(Number(String(cup).replace("cup", "")));
        if (!gift) return;                      // ค่าแปลก/ไม่มีในรายการ -> ข้าม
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

// แสดง Interests เป็นป้ายเล็กๆ (span class interest-option) ใช้ textContent กันการแทรกโค้ด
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

// แสดงสรุปของขวัญ (ส่วน Gifts ในโปรไฟล์)
//   summary = { given: { "1": 3 }, received: { "2": 1 } } มาจาก getGiftSummary() ใน server.js
// ผลลัพธ์: 1 แถวต่อของขวัญ 1 ชนิด (รูป + "ให้ x · ได้รับ y") และบรรทัดรวมด้านล่าง
function renderGiftSummary(container, summary) {
    container.innerHTML = "";
    const given = (summary && summary.given) || {};
    const received = (summary && summary.received) || {};
    let totalGiven = 0, totalReceived = 0;

    GIFT_CATALOG.forEach(gift => {
        const g = given[gift.id] || 0, r = received[gift.id] || 0;
        totalGiven += g;
        totalReceived += r;
        if (!g && !r) return;                   // ชนิดนี้ไม่เคยให้/ได้รับ -> ไม่ต้องโชว์แถว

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

    // ไม่มีของขวัญเลย -> โชว์ข้อความแทน + ใส่ class no-gifts ไว้จัดสไตล์
    if (!totalGiven && !totalReceived) {
        container.textContent = "ยังไม่มีของขวัญ";
        return container.classList.add("no-gifts");
    }
    // บรรทัดรวมท้ายสุด (class gift-total)
    const total = document.createElement("div");
    total.className = "gift-total";
    total.textContent = `รวม: ให้ไป ${totalGiven} ชิ้น · ได้รับ ${totalReceived} ชิ้น`;
    container.appendChild(total);
}
