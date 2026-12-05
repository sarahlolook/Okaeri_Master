// ใช้ร่วมกันทุกหน้าที่ต้อง login ก่อน (feed, profile, ฯลฯ)
// - ถ้ายังไม่ login -> เด้งไปหน้าแรก (index.html) ให้เลือกสมัครหรือล็อกอิน
// - ถ้า login แล้ว -> เอา display_name (ชื่อที่ตั้งไว้ใน Edit Profile) ไปใส่ทุก element ที่มี class "js-username"
//   username (ตอนสมัคร) ใช้ล็อกอินอย่างเดียว ไม่เอามาโชว์แล้ว
window.okaeriGetMe = async function okaeriGetMe() {
    const res = await fetch("/api/me");
    if (!res.ok) {
        window.location.href = "/";
        return null;
    }
    return res.json();
};

(async () => {
    try {
        const user = await window.okaeriGetMe();
        if (!user) return;
        const displayName = user.display_name || user.username;
        document.querySelectorAll(".js-username").forEach(el => {
            el.textContent = displayName;
        });

        // Role ของบัญชี (ตั้งใน Edit Profile): ใส่ข้อความ + รูปให้ทุกหน้า
        const isMaid = user.role === "maid";
        document.querySelectorAll(".js-role").forEach(el => {
            el.textContent = isMaid ? "Maid" : "Master";
        });
        document.querySelectorAll(".js-role-img").forEach(img => {
            img.src = isMaid ? "../images/maid.png" : "../images/master.png";
        });
    } catch (err) {
        console.error("auth check failed", err);
    }
})();
