const gifts = [
    {
        id: 1,
        name: "Tea",
        image: "../images/stickers/sticker1.png",
        description: "A warm cup of tea!"
    },
    {
        id: 2,
        name: "Flowers",
        image: "../images/stickers/sticker1.png",
        description: "A lovely bouquet of flowers!"
    },
    {
        id: 3,
        name: "Cake",
        image: "../images/stickers/sticker1.png",
        description: "A sweet treat for you!"
    }
];

const giftList = document.getElementById("gift_list");

// Display gift options
gifts.forEach(gift => {

    const giftButton = document.createElement("button");

    giftButton.classList.add("gift_button");

    giftButton.innerHTML = `
        <img src="${gift.image}" class="gift_image" alt="${gift.name}">
        <p>${gift.name}</p>
    `;

    giftButton.addEventListener("click", () => {
        sendGift(gift);
    });

    giftList.appendChild(giftButton);
});


// Send selected gift
function sendGift(gift) {

    console.log("Sending gift:", gift.name);

    // We'll connect this to Socket.IO next.
}