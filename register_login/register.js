document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("myRegister");

    form.addEventListener("submit", async (e) => {
        e.preventDefault();

        const username = form.username.value.trim();
        const passwords = form.querySelectorAll('input[name="password"]');
        const password = passwords[0].value;
        const confirmPassword = passwords[1].value;
        const bday = form.bday.value;
        const roleInput = form.querySelector('input[name="role"]:checked');
        const email = form.email.value.trim();

        if (!roleInput) {
            alert("กรุณาเลือก Role");
            return;
        }
        if (password !== confirmPassword) {
            alert("รหัสผ่านไม่ตรงกัน");
            return;
        }

        try {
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
