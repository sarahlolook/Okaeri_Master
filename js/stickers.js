// สติกเกอร์ในแชท (การส่งอยู่ใน chat.js: popup.js คัดลอก HTML ไปแสดง จึงใช้ data-id แทนการผูก click ตรงๆ)
const stickers = [
    { id: 1, name: "Heart", image: "../images/stickers/sticker1.png" },
    { id: 2, name: "B", image: "../images/stickers/sticker2.png" },
    { id: 3, name: "C", image: "../images/stickers/sticker3.png" },
    { id: 4, name: "D", image: "../images/stickers/sticker4.png" }
];

document.getElementById("sticker_list").innerHTML = stickers.map(s =>
    `<img src="${s.image}" alt="${s.name}" class="sticker_img" data-id="${s.id}">`).join("");
