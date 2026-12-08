// =====================================================================
// viewfeed.js - หน้าดูโพสต์เต็ม + คอมเมนต์
// =====================================================================

// หน้าดูโพสต์เดียว: ดึงโพสต์ + comment จาก API ตาม id ใน URL
// อ่าน id โพสต์จาก URL เช่น viewfeed.html?id=5 -> 5
const postId = Number(new URLSearchParams(window.location.search).get("id"));
const msgInput = document.getElementById("userMsg");
const sendBtn = document.getElementById("submitmsg");
const commentList = document.getElementById("comment-list");

// notFound: ไม่เจอโพสต์ -> แสดงข้อความแทนเนื้อหา
const notFound = () => { document.querySelector(".card").textContent = "Post not found."; };

// loadPost: ดึงโพสต์ GET /api/posts/:id แล้วใส่ลงหน้า (ใช้ textContent กันการแทรกโค้ด)
async function loadPost() {
    try {
        const res = postId && await fetch(`/api/posts/${postId}`);
        if (!res || !res.ok) return notFound();
        const post = await res.json();

        document.getElementById("post-username").textContent = post.username;
        document.getElementById("post-topic").textContent = post.topic;
        document.getElementById("post-time").textContent = formatTime(post.created_at);
        document.getElementById("post-content").textContent = post.content;
        const img = document.getElementById("post-image");
        if (post.image) img.src = post.image;
        else img.style.display = "none";

        // ตั้งปุ่มใจ: ใส่ id โพสต์ให้ likes.js ใช้ตอนกด แล้ววาดสถานะใจ
        const heartBtn = document.querySelector(".heart_button");
        heartBtn.dataset.id = post.id;
        renderHeart(heartBtn, !!post.liked, post.likeCount || 0);   // จาก js/likes.js
    } catch (err) {
        console.error(err);
        notFound();
    }
}

// renderComment: สร้างคอมเมนต์ 1 อัน (ชื่อ + เวลา + ข้อความ) ต่อท้ายรายการ
function renderComment(c) {
    const div = document.createElement("div");
    div.className = "comment";
    const strong = document.createElement("strong");
    strong.textContent = c.username;
    const time = document.createElement("small");
    time.textContent = " " + formatTime(c.created_at);
    const p = document.createElement("p");
    p.textContent = c.content;   // textContent กันการแทรกโค้ด HTML
    div.append(strong, time, p);
    commentList.appendChild(div);
}

// loadComments: ดึงคอมเมนต์ทั้งหมด GET /api/posts/:id/comments
async function loadComments() {
    if (!postId) return;
    try {
        const res = await fetch(`/api/posts/${postId}/comments`);
        if (!res.ok) return;
        commentList.innerHTML = "";
        (await res.json()).forEach(renderComment);
    } catch (err) {
        console.error(err);
    }
}

// sendComment: ส่งคอมเมนต์ POST /api/posts/:id/comments
// สำเร็จ -> แสดงคอมเมนต์ใหม่ทันทีและล้างช่องพิมพ์
async function sendComment() {
    const content = msgInput.value.trim();
    if (!content || !postId) return;

    sendBtn.disabled = true;
    try {
        const res = await fetch(`/api/posts/${postId}/comments`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content })
        });
        const data = await res.json();
        if (!res.ok) return alert(data.error || "ส่ง comment ไม่สำเร็จ");
        renderComment(data.comment);
        msgInput.value = "";
    } catch (err) {
        console.error(err);
        alert("เชื่อมต่อ server ไม่ได้");
    } finally {
        sendBtn.disabled = false;
    }
}

// กดปุ่มส่ง หรือกด Enter = ส่งคอมเมนต์
sendBtn.addEventListener("click", sendComment);
msgInput.addEventListener("keydown", e => { if (e.key === "Enter") sendComment(); });
// เปิดหน้า -> โหลดโพสต์และคอมเมนต์
loadPost();
loadComments();
