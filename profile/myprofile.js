// ===== My Feed: โพสต์ของฉัน (ข้อ 3) =====
const feedContainer = document.getElementById("feed-container");

function formatPostTime(iso) {
    return new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
}

function renderMyFeed(posts) {
    feedContainer.innerHTML = "";
    posts.forEach(post => {
        feedContainer.innerHTML += `
            <div class="card_white">
                <a href="editfeed.html?id=${post.id}">Edit</a>
                <button type="button" class="delete-post-btn" data-id="${post.id}">Delete</button><br>

                <span class="post-username">${post.username}</span>
                <small class="post-date">${formatPostTime(post.created_at)}</small>

                <h2>${post.topic}</h2>

                <div class="feed_main">
                    <span class="text-clip">${post.content}</span>
                    <a href="../feed/viewfeed.html?id=${post.id}" class="expand_text seemore">>>See More</a>
                </div>

                ${post.image ? `<div class="feed_side"><img src="${post.image}" class="pfp_img" alt="preview"></div>` : ""}

                <div class="feed_main">
                    <button class="heart_button" data-id="${post.id}">&#9825;</button>
                    <a href="../feed/viewfeed.html?id=${post.id}">Comment</a>
                </div>
            </div>
        `;
    });
}

async function loadMyFeed() {
    try {
        const res = await fetch("/api/posts?mine=1");
        if (!res.ok) return;
        const posts = await res.json();
        renderMyFeed(posts);
        if (window.initHeartsFromPosts) initHeartsFromPosts(posts);
    } catch (err) {
        console.error(err);
    }
}
loadMyFeed();

// ปุ่ม Delete ในการ์ดโพสต์ (ใช้ event delegation เพราะการ์ดถูกสร้างใหม่ทุกครั้งที่โหลด feed)
feedContainer.addEventListener("click", async (e) => {
    const btn = e.target.closest(".delete-post-btn");
    if (!btn) return;
    if (!confirm("ต้องการลบโพสต์นี้ใช่ไหม? (ลบแล้วกู้คืนไม่ได้)")) return;

    btn.disabled = true;
    try {
        const res = await fetch(`/api/posts/${btn.dataset.id}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || "ลบไม่สำเร็จ");
            btn.disabled = false;
            return;
        }
        loadMyFeed();
    } catch (err) {
        console.error(err);
        alert("เชื่อมต่อ server ไม่ได้");
        btn.disabled = false;
    }
});

// ===== Create Post popup =====
// หมายเหตุ: popup.js จะ copy innerHTML ของ #popup_create_post ไปไว้ใน #popup_content ตอนเปิด popup
// ดังนั้นห้าม bind event ด้วย id ตรงๆ (element เดิมจะถูกแทนที่ทุกครั้งที่เปิด popup ใหม่)
// ต้องดัก event จาก #popup_content (event delegation) แทน
const popupContent = document.getElementById("popup_content");

function qs(sel) {
    return popupContent.querySelector(sel);
}

function resetCreateForm() {
    const topic = qs("#create-topic");
    const content = qs("#create-content");
    const fileInput = qs("#create-image-file");
    const preview = qs("#create-image-preview");
    if (topic) topic.value = "";
    if (content) content.value = "";
    if (fileInput) fileInput.value = "";
    if (preview) {
        preview.src = "";
        preview.style.display = "none";
    }
}

popupContent.addEventListener("click", (e) => {
    if (e.target.closest("#create-image")) {
        const fileInput = qs("#create-image-file");
        if (fileInput) fileInput.click();
        return;
    }

    if (e.target.closest("#reset-btn")) {
        resetCreateForm();
        return;
    }

    if (e.target.closest("#save-btn")) {
        savePost();
        return;
    }
});

popupContent.addEventListener("change", (e) => {
    if (e.target.id !== "create-image-file") return;
    const file = e.target.files[0];
    const preview = qs("#create-image-preview");
    if (!file || !preview) return;

    const reader = new FileReader();
    reader.onload = () => {
        preview.src = reader.result;
        preview.style.display = "block";
    };
    reader.readAsDataURL(file);
});

async function savePost() {
    const topic = qs("#create-topic").value.trim();
    const content = qs("#create-content").value.trim();
    const fileInput = qs("#create-image-file");
    const file = fileInput && fileInput.files[0];

    if (!topic || !content) {
        alert("กรอก Topic และ Description ให้ครบ");
        return;
    }

    const formData = new FormData();
    formData.append("topic", topic);
    formData.append("content", content);
    if (file) formData.append("image", file);

    try {
        const res = await fetch("/api/posts", { method: "POST", body: formData });
        const data = await res.json();

        if (!res.ok) {
            alert(data.error || "โพสต์ไม่สำเร็จ");
            return;
        }

        resetCreateForm();
        document.getElementById("popup").style.display = "none";
        loadMyFeed();
    } catch (err) {
        console.error(err);
        alert("เชื่อมต่อ server ไม่ได้");
    }
}

// ===== My Profile: Drinks (ดึงจาก DB ของบัญชีที่ login อยู่) =====
const profileCups = document.getElementById("profile-cups");

(async () => {
    try {
        const res = await fetch("/api/me");
        if (!res.ok) return;

        const me = await res.json();
        const cups = me.favCup || [];

        profileCups.innerHTML = "";

        // value ของ checkbox -> รูปแก้ว (ตรงกับ editprofile.html)
        const cupImages = {
            cup1: "../images/drinks/drink_icon.png",
            cup2: "../images/drinks/drink2_icon.png",
            cup3: "../images/drinks/drink3_icon.png"
        };

        cups.forEach(cup => {
            if (!cupImages[cup]) return;
            const label = document.createElement("label");
            label.className = "cup-option";
            const img = document.createElement("img");
            img.src = cupImages[cup];
            img.className = "cup_icon";
            img.alt = cup;
            label.appendChild(img);
            profileCups.appendChild(label);
        });

    } catch (err) {
        console.error(err);
    }
})();

// ===== My Profile: Interests (ดึงจาก DB ของบัญชีที่ login อยู่) =====
const profileInterests = document.getElementById("profile-interests");

(async () => {
    try {
        const res = await fetch("/api/interests");
        if (!res.ok) return;
        const interests = await res.json();
        profileInterests.innerHTML = "";
        interests.forEach(interest => {
            const span = document.createElement("span");
            span.className = "interest-option";
            span.textContent = interest;
            profileInterests.appendChild(span);
        });
    } catch (err) {
        console.error(err);
    }
})();


// ===== My Profile: ประวัติของขวัญจากแชท (ให้ไป / ได้รับ) =====
(async () => {
    const box = document.getElementById("profile-gifts");
    if (!box) return;
    try {
        const res = await fetch("/api/gifts");
        if (!res.ok) return;
        renderGiftSummary(box, await res.json());
    } catch (err) {
        console.error(err);
    }
})();
