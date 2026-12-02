// กดใจ (heart): เก็บลง DB จริงผ่าน /api/posts/:id/like (ก่อนหน้านี้เก็บแค่ localStorage ในเครื่องตัวเอง)
// ใช้ event delegation เพราะการ์ดโพสต์ถูกสร้างใหม่ทุกครั้งที่ fetch ฟีด (feed.js / myprofile.js)

function renderHeart(button, liked, likeCount) {
    button.classList.toggle("liked", liked);
    button.dataset.liked = liked ? "1" : "0";

    let countEl = button.nextElementSibling;
    if (!countEl || !countEl.classList || !countEl.classList.contains("heart_count")) {
        countEl = document.createElement("span");
        countEl.className = "heart_count";
        button.after(countEl);
    }
    countEl.textContent = likeCount;
}

// เรียกตอนการ์ดโพสต์ถูก render เสร็จ เพื่อใส่ตัวเลขไลก์เริ่มต้น (ถ้า API ส่ง likeCount/liked มาด้วย)
function initHeartsFromPosts(posts) {
    posts.forEach(post => {
        const btn = document.querySelector(`.heart_button[data-id="${post.id}"]`);
        if (btn) renderHeart(btn, !!post.liked, post.likeCount || 0);
    });
}

document.addEventListener("click", async function (event) {
    const heart = event.target.closest(".heart_button");
    if (!heart) return;

    const postId = heart.dataset.id;
    if (!postId) return;

    heart.disabled = true;
    try {
        const res = await fetch(`/api/posts/${postId}/like`, { method: "POST" });
        const data = await res.json();

        if (!res.ok) {
            alert(data.error || "กดใจไม่สำเร็จ");
            return;
        }

        renderHeart(heart, data.liked, data.likeCount);
    } catch (err) {
        console.error(err);
    } finally {
        heart.disabled = false;
    }
});
