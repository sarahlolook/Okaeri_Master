// login.js - หน้าเข้าสู่ระบบ (ล็อกอิน / เข้าแบบ Guest)

// รอให้ HTML โหลดเสร็จก่อน (ไฟล์นี้ถูกโหลดใน <head> จึงต้องรอ) แล้วค่อยหา element
document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("myLogin");
    const guestBtn = document.getElementById("guestBtn");

    // ปุ่ม Guest: POST /api/guest -> เข้าใช้งานได้เลยโดยไม่ต้องสมัคร แล้วไปหน้า Feed
    guestBtn.addEventListener("click", async () => {
        try {
            const res = await fetch("/api/guest", { method: "POST" });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || "เข้าแบบ guest ไม่สำเร็จ");
                return;
            }
            window.location.href = "../feed/feed.html";
        } catch (err) {
            console.error(err);
            alert("เชื่อมต่อ server ไม่ได้");
        }
    });

    // ฟอร์มล็อกอิน: preventDefault กันฟอร์มรีโหลดหน้า แล้วส่งเองด้วย fetch
    // POST /api/login พร้อม username + password -> สำเร็จไปหน้า Feed, ไม่สำเร็จแจ้ง error จาก server
    form.addEventListener("submit", async (e) => {
        e.preventDefault();

        const username = form.username.value.trim();
        const password = form.password.value;

        try {
            const res = await fetch("/api/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username, password })
            });
            const data = await res.json();

            if (!res.ok) {
                alert(data.error || "ล็อกอินไม่สำเร็จ");
                return;
            }

            window.location.href = "../feed/feed.html";
        } catch (err) {
            console.error(err);
            alert("เชื่อมต่อ server ไม่ได้");
        }
    });
});
