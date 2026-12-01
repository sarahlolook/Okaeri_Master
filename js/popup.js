//pop-up card
const open_popup = document.querySelectorAll(".open_popup");
const popup = document.querySelector(".popup_bg");
const popup_content = document.getElementById("popup_content");
const popupCard = popup.querySelector(".popup_card");

// Show selected popup
function showPopup(content_id) {
    const content = document.getElementById(content_id);

    if (!content) return;

    popup_content.innerHTML = content.innerHTML;
    popupCard.className = content.className;

    popup.style.display = "block";
}

// Open popup from buttons outside the popup
open_popup.forEach(function(button) {
    button.addEventListener("click", function() {
        showPopup(this.dataset.popup);
    });
});

// Handle buttons inside popup content
popup.addEventListener("click", function(event) {

    // Close popup
    if (event.target.closest(".popup_close")) {
        popup.style.display = "none";
        return;
    }

    // Switch to another popup
    const button = event.target.closest(".open_popup");

    if (button && popup_content.contains(button)) {
        showPopup(button.dataset.popup);
    }
});


const stickerList = document.getElementById("sticker_list");

stickers.forEach(sticker => {
    const img = document.createElement("img");

    img.src = sticker.image;
    img.alt = sticker.name;
    img.classList.add("sticker_img");

    img.onclick = () => sendSticker(sticker.id);

    stickerList.appendChild(img);
});