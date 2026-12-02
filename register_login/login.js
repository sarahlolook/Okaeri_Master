document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("myLogin");
    const guestBtn = document.getElementById("guestBtn");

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
