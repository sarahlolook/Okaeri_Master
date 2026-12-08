// =====================================================================
// popup.js - ระบบหน้าต่าง popup ที่ใช้ทั้งเว็บ (โปรไฟล์, Serve, เปียโน, สติกเกอร์, สร้างโพสต์)
// =====================================================================

// หน้าต่าง popup: กดปุ่ม .open_popup (data-popup="id ของ template") -> คัดลอก HTML ของ template มาแสดง
// หมายเหตุ: เป็นการคัดลอก HTML ดังนั้น event ที่ผูกไว้กับ element ใน template จะไม่ติดมาด้วย
// popup = พื้นหลังมืดทั้งจอ, popup_content = พื้นที่ใส่เนื้อหา, popupCard = กรอบการ์ด
const popup = document.querySelector(".popup_bg");
const popup_content = document.getElementById("popup_content");
const popupCard = popup.querySelector(".popup_card");

// showPopup(id): เปิด popup ด้วยเนื้อหาของ template ที่มี id นั้น
// คัดลอกทั้ง HTML และ class (หน้าตาตาม template) แล้วโชว์ popup
function showPopup(contentId) {
    const content = document.getElementById(contentId);
    if (!content) return;
    popup_content.innerHTML = content.innerHTML;
    popupCard.className = content.className;
    popup.style.display = "block";
}

// ปุ่มเปิด popup ทั้งนอกและในหน้าต่าง popup (สลับไปอีกหน้าต่าง) + ปุ่มปิด
document.addEventListener("click", e => {
    // กดปุ่ม X (.popup_close) -> ซ่อน popup
    if (e.target.closest(".popup_close")) return (popup.style.display = "none");
    // กดปุ่ม .open_popup -> เปิด template ตามค่า data-popup ของปุ่ม
    const button = e.target.closest(".open_popup");
    if (button && button.dataset.popup) showPopup(button.dataset.popup);
});
