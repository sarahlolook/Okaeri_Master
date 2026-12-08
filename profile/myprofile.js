// =====================================================================
// myprofile.js - หน้า My Profile
// =====================================================================

// หน้า My Profile: โพสต์ของฉัน (สร้าง / ลบ) + Drinks, Interests, ประวัติของขวัญของบัญชี
const feedContainer = document.getElementById("feed-container");

// ===== My Feed =====
// loadMyFeed: ดึงเฉพาะโพสต์ของฉัน (?mine=1) แล้ววาดการ์ดแบบมีปุ่ม Edit/Delete (mine = true)
async function loadMyFeed() {
    try {
        const res = await fetch("/api/posts?mine=1");
        if (res.ok) renderPosts(feedContainer, await res.json(), true);   // จาก js/likes.js
    } catch (err) {
        console.error(err);
    }
}
loadMyFeed();

// ปุ่ม Delete ในการ์ดโพสต์
feedContainer.addEventListener("click", async e => {
    const btn = e.target.closest(".delete-post-btn");
    if (!btn || !confirm("ต้องการลบโพสต์นี้ใช่ไหม? (ลบแล้วกู้คืนไม่ได้)")) return;

    btn.disabled = true;
    try {
        // DELETE /api/posts/:id แล้วโหลดฟีดใหม่
        const res = await fetch(`/api/posts/${btn.dataset.id}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "ลบไม่สำเร็จ");
        loadMyFeed();
    } catch (err) {
        alert(err.message === "Failed to fetch" ? "เชื่อมต่อ server ไม่ได้" : err.message);
        btn.disabled = false;
    }
});

// ===== Create Post popup =====
// popup.js คัดลอก HTML ของ #popup_create_post ไปไว้ใน #popup_content ทุกครั้งที่เปิด
// จึงต้องดัก event จาก #popup_content แทนการผูกกับ id ตรงๆ
const popupContent = document.getElementById("popup_content");
// qs: ตัวช่วยหา element ภายใน popup ที่เปิดอยู่
const qs = sel => popupContent.querySelector(sel);

// resetCreateForm: ล้างช่องกรอกและรูปตัวอย่างในฟอร์มสร้างโพสต์
function resetCreateForm() {
    ["#create-topic", "#create-content", "#create-image-file"].forEach(sel => { if (qs(sel)) qs(sel).value = ""; });
    const preview = qs("#create-image-preview");
    if (preview) { preview.src = ""; preview.style.display = "none"; }
}

// ปุ่มในฟอร์ม: เลือกรูป / Reset / Save
popupContent.addEventListener("click", e => {
    if (e.target.closest("#create-image")) qs("#create-image-file")?.click();
    else if (e.target.closest("#reset-btn")) resetCreateForm();
    else if (e.target.closest("#save-btn")) savePost();
});

// เลือกรูป -> แสดงตัวอย่าง
popupContent.addEventListener("change", e => {
    const file = e.target.id === "create-image-file" && e.target.files[0];
    const preview = qs("#create-image-preview");
    if (!file || !preview) return;
    const reader = new FileReader();
    reader.onload = () => { preview.src = reader.result; preview.style.display = "block"; };
    reader.readAsDataURL(file);
});

// savePost: สร้างโพสต์ใหม่ POST /api/posts (ส่งแบบ FormData เพราะมีไฟล์รูป)
// สำเร็จ -> ล้างฟอร์ม ปิด popup และโหลดฟีดใหม่
async function savePost() {
    const topic = qs("#create-topic").value.trim();
    const content = qs("#create-content").value.trim();
    const file = qs("#create-image-file")?.files[0];
    if (!topic || !content) return alert("กรอก Topic และ Description ให้ครบ");

    const formData = new FormData();
    formData.append("topic", topic);
    formData.append("content", content);
    if (file) formData.append("image", file);

    try {
        const res = await fetch("/api/posts", { method: "POST", body: formData });
        const data = await res.json();
        if (!res.ok) return alert(data.error || "โพสต์ไม่สำเร็จ");
        resetCreateForm();
        document.getElementById("popup").style.display = "none";
        loadMyFeed();
    } catch (err) {
        console.error(err);
        alert("เชื่อมต่อ server ไม่ได้");
    }
}

// ===== Drinks / Interests / ประวัติของขวัญ (ตัวช่วยจาก js/gift_catalog.js) =====
// Drinks มาจากข้อมูลบัญชี (/api/me)
okaeriGetMe().then(me => me && renderCups(document.getElementById("profile-cups"), me.favCup));

// getJson: ตัวช่วย fetch แล้วแปลงเป็น JSON (ไม่สำเร็จ -> null)
const getJson = url => fetch(url).then(res => (res.ok ? res.json() : null)).catch(console.error);
getJson("/api/interests").then(list => list && renderTags(document.getElementById("profile-interests"), list));
getJson("/api/gifts").then(summary => {
    const box = document.getElementById("profile-gifts");
    if (summary && box) renderGiftSummary(box, summary);
});
