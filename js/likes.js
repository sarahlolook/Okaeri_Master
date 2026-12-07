// การ์ดโพสต์ + ปุ่มกดใจ (ใช้ใน feed.js / myprofile.js / viewfeed.js) ต้องโหลด auth.js ก่อน

// สร้าง HTML การ์ดโพสต์ 1 ใบ (mine = true -> การ์ดในหน้า My Feed มีปุ่ม Edit / Delete)
function postCardHtml(post, mine = false) {
    const view = `../feed/viewfeed.html?id=${post.id}`;
    return `
        <div class="card_white" data-post-id="${post.id}">
            ${mine ? `<a href="editfeed.html?id=${post.id}">Edit</a>
            <button type="button" class="delete-post-btn" data-id="${post.id}">Delete</button><br>` : ""}
            <span class="post-username">${escapeHtml(post.username)}</span>
            <small class="post-date">${formatTime(post.created_at)}</small>
            <h2>${escapeHtml(post.topic)}</h2>
            <div class="feed_main">
                <span class="text-clip">${escapeHtml(post.content)}</span>
                <a href="${view}" class="${mine ? "expand_text " : ""}seemore">${mine ? "&gt;&gt;See More" : "&gt;&gt;See Full Post"}</a>
            </div>
            ${post.image ? `<div class="feed_side"><img src="${escapeHtml(post.image)}" class="${mine ? "pfp_img" : "preview_img"}" alt="preview"></div>` : ""}
            <div class="feed_main">
                <button class="heart_button" data-id="${post.id}">&#9825;</button>
                <a href="${view}">Comment</a>
            </div>
        </div>`;
}

// วาดการ์ดทั้งหมดลง container แล้วใส่จำนวนใจ
function renderPosts(container, posts, mine = false) {
    container.innerHTML = posts.map(post => postCardHtml(post, mine)).join("");
    posts.forEach(post => {
        const btn = container.querySelector(`.heart_button[data-id="${post.id}"]`);
        if (btn) renderHeart(btn, !!post.liked, post.likeCount || 0);
    });
}

// ปุ่มใจ: สีตามที่กดแล้วหรือยัง + ตัวเลขข้างปุ่ม
function renderHeart(button, liked, likeCount) {
    button.classList.toggle("liked", liked);
    let countEl = button.nextElementSibling;
    if (!countEl || !countEl.classList.contains("heart_count")) {
        countEl = document.createElement("span");
        countEl.className = "heart_count";
        button.after(countEl);
    }
    countEl.textContent = likeCount;
}

// กดใจ (ดักทั้งหน้า เพราะการ์ดถูกสร้างใหม่ทุกครั้งที่โหลดฟีด)
document.addEventListener("click", async event => {
    const heart = event.target.closest(".heart_button");
    if (!heart || !heart.dataset.id) return;

    heart.disabled = true;
    try {
        const res = await fetch(`/api/posts/${heart.dataset.id}/like`, { method: "POST" });
        const data = await res.json();
        if (!res.ok) return alert(data.error || "กดใจไม่สำเร็จ");
        renderHeart(heart, data.liked, data.likeCount);
    } catch (err) {
        console.error(err);
    } finally {
        heart.disabled = false;
    }
});
