function getLikedPosts() {
    return JSON.parse(localStorage.getItem("likedPosts")) || [];
}

function updateHearts() {
    const likedPosts = getLikedPosts();

    document.querySelectorAll(".heart_button").forEach(heart => {
        const liked = likedPosts.includes(Number(heart.dataset.id));

        heart.classList.toggle("liked", liked);
    });
}

document.addEventListener("click", function(event) {
    const heart = event.target.closest(".heart_button");

    if (heart) {
        const postId = Number(heart.dataset.id);
        let likedPosts = getLikedPosts();

        if (likedPosts.includes(postId)) {
            likedPosts = likedPosts.filter(id => id !== postId);
        } else {
            likedPosts.push(postId);
        }

        localStorage.setItem("likedPosts", JSON.stringify(likedPosts));

        updateHearts();
    }
});

updateHearts();