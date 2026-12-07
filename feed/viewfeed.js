// หน้าดูโพสต์เดียว: ดึงโพสต์ + comment จาก API ตาม id ใน URL
const postId = Number(new URLSearchParams(window.location.search).get("id"));
const msgInput = document.getElementById("userMsg");
const sendBtn = document.getElementById("submitmsg");
const commentList = document.getElementById("comment-list");

const notFound = () => { document.querySelector(".card").textContent = "Post not found."; };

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

        const heartBtn = document.querySelector(".heart_button");
        heartBtn.dataset.id = post.id;
        renderHeart(heartBtn, !!post.liked, post.likeCount || 0);   // จาก js/likes.js
    } catch (err) {
        console.error(err);
        notFound();
    }
}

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

sendBtn.addEventListener("click", sendComment);
msgInput.addEventListener("keydown", e => { if (e.key === "Enter") sendComment(); });
loadPost();
loadComments();
