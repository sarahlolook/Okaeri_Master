// รายการของขวัญ (ใช้แสดงประวัติของขวัญในหน้า Profile และในโปรไฟล์คู่สนทนาในแชท)
// ถ้าแก้ของขวัญใน livechat/serve_tea.js ให้แก้ตรงนี้ให้ตรงกันด้วย (id, name, image)
const GIFT_CATALOG = [
    { id: 1, name: "Welcome Drink", image: "../images/drinks/drink_icon.png" },
    { id: 2, name: "Hot Camomile", image: "../images/drinks/drink2_icon.png" },
    { id: 3, name: "Star Cup", image: "../images/drinks/drink3_icon.png" }
];

// วาดประวัติของขวัญลงใน container
// summary = { given: { "1": 3 }, received: { "2": 1 } }
function renderGiftSummary(container, summary) {
    container.innerHTML = "";
    const given = (summary && summary.given) || {};
    const received = (summary && summary.received) || {};

    let totalGiven = 0, totalReceived = 0;
    GIFT_CATALOG.forEach(gift => {
        const g = given[gift.id] || 0;
        const r = received[gift.id] || 0;
        totalGiven += g;
        totalReceived += r;
        if (g === 0 && r === 0) return;

        const row = document.createElement("div");
        row.className = "gift-row";

        const img = document.createElement("img");
        img.src = gift.image;
        img.alt = gift.name;
        img.title = gift.name;
        img.className = "gift-row-icon";

        const text = document.createElement("span");
        text.textContent = `ให้ ${g} · ได้รับ ${r}`;

        row.append(img, text);
        container.appendChild(row);
    });

    if (totalGiven === 0 && totalReceived === 0) {
        container.textContent = "ยังไม่มีของขวัญ";
        container.classList.add("no-gifts");
        return;
    }

    const total = document.createElement("div");
    total.className = "gift-total";
    total.textContent = `รวม: ให้ไป ${totalGiven} ชิ้น · ได้รับ ${totalReceived} ชิ้น`;
    container.appendChild(total);
}
