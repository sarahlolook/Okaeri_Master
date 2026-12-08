// feed.js - หน้า Feed: ดึงโพสต์ทั้งหมดจาก GET /api/posts แล้วให้ renderPosts (likes.js) วาดการ์ด

// Feed สาธารณะ: โพสต์จากทุกคน เรียงใหม่สุดก่อน (server เรียงมาให้แล้ว)
fetch("/api/posts")
    .then(res => (res.ok ? res.json() : []))
    .then(posts => renderPosts(document.getElementById("feed-container"), posts))   // จาก js/likes.js
    .catch(console.error);
