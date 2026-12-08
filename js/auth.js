// =====================================================================
// auth.js - ไฟล์กลางที่ทุกหน้า (ที่ต้องล็อกอิน) โหลดเป็นไฟล์แรก
// =====================================================================

// ใช้ร่วมกันทุกหน้าที่ต้องล็อกอิน (โหลดไฟล์นี้ก่อนสคริปต์อื่นของหน้า)
// - ยังไม่ล็อกอิน -> เด้งไปหน้าแรก (index.html)
// - ล็อกอินแล้ว -> ใส่ชื่อ (display_name) ให้ทุก .js-username และ Role ให้ทุก .js-role / .js-role-img
// - ปุ่มสลับ Role บน navbar (.roleSwitch) และปุ่ม LOG-OUT

// ดึงข้อมูลบัญชีครั้งเดียวต่อหน้า (สคริปต์อื่นเรียกซ้ำได้ ไม่ยิง request ใหม่)
// mePromise: เก็บผลการเรียก /api/me ไว้ (cache) -> ทั้งหน้ายิง request แค่ครั้งเดียว
// window.okaeriGetMe = ทำให้ไฟล์อื่น (chat.js, myprofile.js ฯลฯ) เรียกใช้ได้
let mePromise = null;
window.okaeriGetMe = function () {
    mePromise = mePromise || fetch("/api/me").then(res => {
        // ล็อกอินอยู่ -> ได้ข้อมูลบัญชี / ไม่ได้ล็อกอิน (401) -> พากลับหน้าแรก
        if (res.ok) return res.json();
        window.location.href = "/";
        return null;
    });
    return mePromise;
};

// ---------- ตัวช่วยที่หลายหน้าใช้ ----------
// วันที่ + เวลา แบบไทย
function formatTime(iso) {
    return new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
}
// กันข้อความที่ผู้ใช้พิมพ์ถูกตีความเป็นโค้ด HTML (ใช้ตอนสร้าง HTML ด้วย innerHTML)
function escapeHtml(text) {
    return String(text ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
// roleImage: รูปตัวละครตามโรล
const roleImage = role => (role === "Maid" ? "../images/maid.png" : "../images/master.png");

// ---------- Role ----------
// โรลปัจจุบัน: อ่านจาก localStorage ก่อน (หน้าแสดงเร็ว) แล้วค่อยอัปเดตจากบัญชีจริงด้านล่าง
let currentRole = localStorage.getItem("userRole") || "Master";

// applyRole: เปลี่ยนโรลที่แสดงทั้งหน้า
// - เก็บลง localStorage ("userRole") ให้หน้าแชทใช้
// - เปลี่ยนข้อความปุ่ม .roleSwitch / .js-role และรูป .js-role-img
function applyRole(role) {
    currentRole = role === "Maid" ? "Maid" : "Master";
    localStorage.setItem("userRole", currentRole); // chat.js ใช้ค่านี้
    document.querySelectorAll(".roleSwitch, .js-role").forEach(el => { el.textContent = currentRole; });
    document.querySelectorAll(".js-role-img").forEach(img => { img.src = roleImage(currentRole); });

    // หน้า Edit Profile: ติ๊ก radio + รูปตัวอย่างให้ตรง
    const radio = document.querySelector(`#editProfileForm input[name="role"][value="${currentRole.toLowerCase()}"]`);
    if (radio) radio.checked = true;
    const preview = document.getElementById("role-preview");
    if (preview) preview.src = roleImage(currentRole);

    window.dispatchEvent(new Event("storage")); // ให้หน้าแชทอัปเดตข้อความ "เข้าแชทในชื่อ..."
}

// กดปุ่มสลับ Master/Maid -> บันทึกลง DB
// ปุ่ม Switch-Role: ส่งโรลตรงข้ามไป POST /api/role
// ระหว่างรอ server ตอบ ปิดปุ่มไว้ (disabled) กันกดรัว
document.querySelectorAll(".roleSwitch").forEach(button => {
    button.textContent = currentRole;
    button.addEventListener("click", async () => {
        const buttons = document.querySelectorAll(".roleSwitch");
        buttons.forEach(b => (b.disabled = true));
        try {
            const res = await fetch("/api/role", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ role: currentRole === "Master" ? "maid" : "master" })
            });
            const data = await res.json();
            if (!res.ok) return alert(data.error || "เปลี่ยน Role ไม่สำเร็จ");
            applyRole(data.role === "maid" ? "Maid" : "Master");
        } catch (err) {
            console.error(err);
            alert("เชื่อมต่อ server ไม่ได้");
        } finally {
            buttons.forEach(b => (b.disabled = false));
        }
    });
});

// ---------- LOG-OUT: ออกจากระบบจริง (ลบการล็อกอินที่ server) แล้วไปหน้าแรก ----------
document.addEventListener("click", e => {
    const link = e.target.closest('a[href$="index.html"][onclick]'); // ปุ่ม LOG-OUT ที่มี confirm
    if (!link || e.defaultPrevented) return;                          // กดยกเลิกใน confirm
    e.preventDefault();
    fetch("/api/logout", { method: "POST" }).finally(() => { window.location.href = link.href; });
});

// ---------- ใส่ชื่อ + Role ของบัญชีลงหน้า ----------
// ตอนเปิดหน้า: ใส่ชื่อผู้ใช้ทุกจุดที่มี class js-username และตั้งโรลตามบัญชี
okaeriGetMe().then(user => {
    if (!user) return;
    document.querySelectorAll(".js-username").forEach(el => { el.textContent = user.display_name || user.username; });
    applyRole(user.role === "maid" ? "Maid" : "Master");
}).catch(err => console.error("auth check failed", err));
