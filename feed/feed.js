// Feed สาธารณะ: โพสต์จากทุกคน เรียงใหม่สุดก่อน (ข้อ 4-5)
const feedContainer = document.getElementById("feed-container");

function formatPostTime(iso) {
    return new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
}

async function loadFeed() {
    try {
        const res = await fetch("/api/posts"); // server เรียง created_at DESC มาให้แล้ว
        if (!res.ok) return;
        const posts = await res.json();

        feedContainer.innerHTML = "";
        posts.forEach(post => {
            feedContainer.innerHTML += `
                <div class="card_white" data-post-id="${post.id}">

                    <span class="post-username">${post.username}</span>
                    <small class="post-date">${formatPostTime(post.created_at)}</small>

                    <h2>${post.topic}</h2>

                    <div class="feed_main">
                        <span class="text-clip">${post.content}</span>

                        <a href="viewfeed.html?id=${post.id}" class="no_link_style">
                            >>See Full Post
                        </a>
                    </div>

                    ${post.image ? `<div class="feed_side"><img src="${post.image}" class="preview_img" alt="preview"></div>` : ""}
                    <div class="feed_main">
                        <button class="heart_button" data-id="${post.id}">&#9825;</button>
                        <a href="../feed/viewfeed.html?id=${post.id}">Comment</a>
                    </div>

                </div>
            `;
        });

        if (window.initHeartsFromPosts) initHeartsFromPosts(posts);
    } catch (err) {
        console.error(err);
    }
}

loadFeed();
