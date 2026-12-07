// ปุ่ม Serve: แสดงรายการของขวัญจาก GIFT_CATALOG (js/gift_catalog.js)
// การส่งจริงอยู่ใน chat.js (popup.js คัดลอก HTML ไปแสดง จึงใช้ data-gift-id แทนการผูก click ตรงๆ)
document.getElementById("gift_list").innerHTML = GIFT_CATALOG.map(gift => `
    <button class="gift_button" data-gift-id="${gift.id}">
        <img src="${gift.image}" class="gift_image" alt="${gift.name}">
        <p>${gift.name}</p>
    </button>`).join("");
