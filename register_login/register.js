// register.js - หน้าสมัครสมาชิก

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("myRegister");

    // กดสมัคร: ดึงค่าจากฟอร์ม (preventDefault กันฟอร์มส่งเองแล้วรีโหลดหน้า)
    form.addEventListener("submit", async (e) => {
        e.preventDefault();

        const username = form.username.value.trim();
        // มีช่องรหัสผ่าน 2 ช่อง (รหัสผ่าน + ยืนยันรหัสผ่าน)
        const passwords = form.querySelectorAll('input[name="password"]');
        const password = passwords[0].value;
        const confirmPassword = passwords[1].value;
        const bday = form.bday.value;
        const roleInput = form.querySelector('input[name="role"]:checked');
        const email = form.email.value.trim();

        // ตรวจก่อนส่ง: ต้องเลือก Role และรหัสผ่านสองช่องต้องตรงกัน
        if (!roleInput) {
            alert("กรุณาเลือก Role");
            return;
        }
        if (password !== confirmPassword) {
            alert("รหัสผ่านไม่ตรงกัน");
            return;
        }

        try {
            // POST /api/register -> server เช็คชื่อซ้ำและเข้ารหัสรหัสผ่าน สำเร็จแล้วไปหน้าล็อกอิน
            const res = await fetch("/api/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username,
                    password,
                    bday,
                    role: roleInput.value,
                    email
                })
            });
            const data = await res.json();

            if (!res.ok) {
                alert(data.error || "สมัครไม่สำเร็จ");
                return;
            }

            window.location.href = "login.html";
        } catch (err) {
            console.error(err);
            alert("เชื่อมต่อ server ไม่ได้");
        }
    });
});
