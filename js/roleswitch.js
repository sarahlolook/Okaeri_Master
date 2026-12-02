// ปุ่มสลับ Role บน navbar: ผูกกับ Role ของบัญชี (ตัวเดียวกับใน Edit Profile)
// กดสลับ -> บันทึกลง DB ผ่าน /api/role แล้วอัปเดตทุกจุดในหน้าที่แสดง Role ทันที
let currentRole = localStorage.getItem("userRole") || "Master"; // ค่าชั่วคราวระหว่างรอโหลดจาก server

const roleSwitches = document.querySelectorAll(".roleSwitch");

function applyRole(role) {
    currentRole = role === "Maid" ? "Maid" : "Master";
    localStorage.setItem("userRole", currentRole); // chat.js ใช้ค่านี้

    roleSwitches.forEach(button => {
        button.textContent = currentRole;
    });

    // ข้อความ/รูป Role ในการ์ดโปรไฟล์ (หน้า Feed, Profile ฯลฯ)
    const isMaid = currentRole === "Maid";
    document.querySelectorAll(".js-role").forEach(el => {
        el.textContent = currentRole;
    });
    document.querySelectorAll(".js-role-img").forEach(img => {
        img.src = isMaid ? "../images/maid.png" : "../images/master.png";
    });

    // หน้า Edit Profile: ติ๊ก radio + รูปตัวอย่างให้ตรง
    const radio = document.querySelector(`#editProfileForm input[name="role"][value="${isMaid ? "maid" : "master"}"]`);
    if (radio) radio.checked = true;
    const preview = document.getElementById("role-preview");
    if (preview) preview.src = isMaid ? "../images/maid.png" : "../images/master.png";

    // หน้าแชท (chat.js) ฟัง event "storage" อยู่แล้ว -> ให้ข้อความ "เข้าแชทในชื่อ..." อัปเดตตาม
    window.dispatchEvent(new Event("storage"));
}

roleSwitches.forEach(button => {
    button.textContent = currentRole;
    button.addEventListener("click", async function() {
        const nextRole = currentRole === "Master" ? "Maid" : "Master";
        roleSwitches.forEach(b => (b.disabled = true));
        try {
            const res = await fetch("/api/role", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ role: nextRole.toLowerCase() })
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || "เปลี่ยน Role ไม่สำเร็จ");
                return;
            }
            applyRole(data.role === "maid" ? "Maid" : "Master");
        } catch (err) {
            console.error(err);
            alert("เชื่อมต่อ server ไม่ได้");
        } finally {
            roleSwitches.forEach(b => (b.disabled = false));
        }
    });
});

// โหลด Role จริงของบัญชีจาก server
(async () => {
    try {
        const res = await fetch("/api/me");
        if (!res.ok) return;
        const me = await res.json();
        applyRole(me.role === "maid" ? "Maid" : "Master");
    } catch (err) {
        console.error(err);
    }
})();
