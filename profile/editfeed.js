// หน้าแก้ไขโพสต์: ดึงโพสต์จาก DB ตาม id ใน URL แล้วบันทึกกลับด้วย PUT /api/posts/:id
const postId = Number(new URLSearchParams(window.location.search).get("id"));
const topicInput = document.getElementById("edit-topic");
const contentInput = document.getElementById("edit-content");
const imageEl = document.getElementById("post-image");
const fileInput = document.getElementById("edit-image-file");
let original = null; // ค่าเดิม ใช้ตอนกด Reset

function fillForm(post) {
    document.getElementById("post-username").textContent = post.username;
    topicInput.value = post.topic;
    contentInput.value = post.content;
    fileInput.value = "";
    imageEl.style.display = post.image ? "" : "none";
    if (post.image) imageEl.src = post.image;
    else imageEl.removeAttribute("src");
}

async function loadPost() {
    try {
        const res = postId && await fetch(`/api/posts/${postId}`);
        if (!res || !res.ok) throw new Error("not found");
        original = await res.json();
        fillForm(original);
    } catch (err) {
        document.querySelector(".card").textContent = "Post not found.";
    }
}

// เลือกรูปใหม่ + preview
document.getElementById("change-image-btn").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { imageEl.src = reader.result; imageEl.style.display = ""; };
    reader.readAsDataURL(file);
});

document.getElementById("reset-btn").addEventListener("click", () => original && fillForm(original));

// Save -> บันทึกลง DB แล้วกลับไป My Feed
document.getElementById("save-btn").addEventListener("click", async () => {
    const topic = topicInput.value.trim();
    const content = contentInput.value.trim();
    if (!topic || !content) return alert("กรอก Topic และ Description ให้ครบ");

    const formData = new FormData();
    formData.append("topic", topic);
    formData.append("content", content);
    if (fileInput.files[0]) formData.append("image", fileInput.files[0]);

    try {
        const res = await fetch(`/api/posts/${postId}`, { method: "PUT", body: formData });
        const data = await res.json();
        if (!res.ok) return alert(data.error || "บันทึกไม่สำเร็จ");
        window.location.href = "myprofile.html#myfeed";
    } catch (err) {
        console.error(err);
        alert("เชื่อมต่อ server ไม่ได้");
    }
});

loadPost();
