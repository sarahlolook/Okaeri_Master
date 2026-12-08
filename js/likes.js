// =====================================================================
// likes.js - สร้างการ์ดโพสต์ + ปุ่มกดใจ (ใช้ร่วม: feed.js, myprofile.js, viewfeed.js)
// =====================================================================

// การ์ดโพสต์ + ปุ่มกดใจ (ใช้ใน feed.js / myprofile.js / viewfeed.js) ต้องโหลด auth.js ก่อน

// สร้าง HTML การ์ดโพสต์ 1 ใบ (mine = true -> การ์ดในหน้า My Feed มีปุ่ม Edit / Delete)
function postCardHtml(post, mine = false) {
    // ลิงก์ไปหน้าดูโพสต์เต็ม (ส่ง id ไปทาง URL: ?id=...)
    const view = `../feed/viewfeed.html?id=${post.id}`;
    // HTML การ์ด 1 ใบ:
    // - mine = true -> มีลิงก์ Edit และปุ่ม Delete
    // - escapeHtml (จาก auth.js) กันข้อความที่ผู้ใช้พิมพ์ถูกตีความเป็นโค้ด HTML
    // - มีรูป -> แสดงรูป, ไม่มีรูป -> ไม่สร้างส่วนรูป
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
    // สร้าง HTML การ์ดทุกใบแล้วต่อกันเป็นก้อนเดียว (join) ใส่ลงหน้า
    container.innerHTML = posts.map(post => postCardHtml(post, mine)).join("");
    posts.forEach(post => {
        const btn = container.querySelector(`.heart_button[data-id="${post.id}"]`);
        if (btn) renderHeart(btn, !!post.liked, post.likeCount || 0);
    });
}

// ปุ่มใจ: สีตามที่กดแล้วหรือยัง + ตัวเลขข้างปุ่ม
function renderHeart(button, liked, likeCount) {
    // liked = true -> ใส่ class liked (ใจสีเข้ม), false -> เอาออก
    button.classList.toggle("liked", liked);
    // หา span ตัวเลขข้างปุ่ม ถ้ายังไม่มีก็สร้างใหม่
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

    // ปิดปุ่มระหว่างรอ server กันกดซ้ำ แล้วเปิดคืนใน finally
    heart.disabled = true;
    try {
        // POST /api/posts/:id/like -> server สลับสถานะใจ แล้วตอบ liked + likeCount ใหม่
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
