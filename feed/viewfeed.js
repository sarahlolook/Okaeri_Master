// หน้าดูโพสต์เดียว: ดึงโพสต์ + comment จริงจาก API ตาม id ใน URL
const params = new URLSearchParams(window.location.search);
const postId = Number(params.get("id"));

const msgInput = document.getElementById("userMsg");
const sendBtn = document.getElementById("submitmsg");
const commentList = document.getElementById("comment-list");

function formatTime(iso) {
    return new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
}

async function loadPost() {
    if (!postId) {
        document.querySelector(".card").textContent = "Post not found.";
        return;
    }

    try {
        const res = await fetch(`/api/posts/${postId}`);
        if (!res.ok) {
            document.querySelector(".card").textContent = "Post not found.";
            return;
        }
        const post = await res.json();

        document.getElementById("post-username").textContent = post.username;
        document.getElementById("post-topic").textContent = post.topic;
        document.getElementById("post-time").textContent = formatTime(post.created_at);
        document.getElementById("post-content").textContent = post.content;

        const img = document.getElementById("post-image");
        if (post.image) {
            img.src = post.image;
        } else {
            img.style.display = "none";
        }

        const heartBtn = document.querySelector(".heart_button");
        heartBtn.dataset.id = post.id;
        if (window.renderHeart) renderHeart(heartBtn, !!post.liked, post.likeCount || 0);
    } catch (err) {
        console.error(err);
        document.querySelector(".card").textContent = "Post not found.";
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
    p.textContent = c.content; // textContent กันการแทรกโค้ด HTML

    div.append(strong, time, p);
    commentList.appendChild(div);
}

async function loadComments() {
    if (!postId) return;
    try {
        const res = await fetch(`/api/posts/${postId}/comments`);
        if (!res.ok) return;
        const comments = await res.json();

        commentList.innerHTML = "";
        comments.forEach(renderComment);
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

        if (!res.ok) {
            alert(data.error || "ส่ง comment ไม่สำเร็จ");
            return;
        }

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
msgInput.addEventListener("keydown", e => {
    if (e.key === "Enter") sendComment();
});

loadPost();
loadComments();
