// หน้าแก้ไขโพสต์: ดึงโพสต์จริงจาก DB ตาม id ใน URL แล้วบันทึกกลับด้วย PUT /api/posts/:id
const params = new URLSearchParams(window.location.search);
const postId = Number(params.get("id"));

const topicInput = document.getElementById("edit-topic");
const contentInput = document.getElementById("edit-content");
const imageEl = document.getElementById("post-image");
const fileInput = document.getElementById("edit-image-file");

let original = null; // เก็บค่าเดิมไว้ใช้ตอนกด Reset

function fillForm(post) {
    document.getElementById("post-username").textContent = post.username;
    topicInput.value = post.topic;
    contentInput.value = post.content;
    fileInput.value = "";
    if (post.image) {
        imageEl.src = post.image;
        imageEl.style.display = "";
    } else {
        imageEl.removeAttribute("src");
        imageEl.style.display = "none";
    }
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
        original = await res.json();
        fillForm(original);
    } catch (err) {
        console.error(err);
        document.querySelector(".card").textContent = "Post not found.";
    }
}

// เลือกรูปใหม่ + preview
document.getElementById("change-image-btn").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        imageEl.src = reader.result;
        imageEl.style.display = "";
    };
    reader.readAsDataURL(file);
});

// Reset = กลับไปเป็นค่าเดิมก่อนแก้
document.getElementById("reset-btn").addEventListener("click", () => {
    if (original) fillForm(original);
});

// Save = บันทึกลง DB แล้วกลับไป My Feed
document.getElementById("save-btn").addEventListener("click", async () => {
    const topic = topicInput.value.trim();
    const content = contentInput.value.trim();
    if (!topic || !content) {
        alert("กรอก Topic และ Description ให้ครบ");
        return;
    }

    const formData = new FormData();
    formData.append("topic", topic);
    formData.append("content", content);
    if (fileInput.files[0]) formData.append("image", fileInput.files[0]);

    try {
        const res = await fetch(`/api/posts/${postId}`, { method: "PUT", body: formData });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || "บันทึกไม่สำเร็จ");
            return;
        }
        window.location.href = "myprofile.html#myfeed";
    } catch (err) {
        console.error(err);
        alert("เชื่อมต่อ server ไม่ได้");
    }
});

loadPost();
