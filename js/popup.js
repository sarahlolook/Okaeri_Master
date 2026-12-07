// หน้าต่าง popup: กดปุ่ม .open_popup (data-popup="id ของ template") -> คัดลอก HTML ของ template มาแสดง
// หมายเหตุ: เป็นการคัดลอก HTML ดังนั้น event ที่ผูกไว้กับ element ใน template จะไม่ติดมาด้วย
const popup = document.querySelector(".popup_bg");
const popup_content = document.getElementById("popup_content");
const popupCard = popup.querySelector(".popup_card");

function showPopup(contentId) {
    const content = document.getElementById(contentId);
    if (!content) return;
    popup_content.innerHTML = content.innerHTML;
    popupCard.className = content.className;
    popup.style.display = "block";
}

// ปุ่มเปิด popup ทั้งนอกและในหน้าต่าง popup (สลับไปอีกหน้าต่าง) + ปุ่มปิด
document.addEventListener("click", e => {
    if (e.target.closest(".popup_close")) return (popup.style.display = "none");
    const button = e.target.closest(".open_popup");
    if (button && button.dataset.popup) showPopup(button.dataset.popup);
});
