// seemore.js - เช็คว่าข้อความยาวเกินกล่องไหม เพื่อแสดงลิงก์ See More

// See More from.. https://medium.com/@vnkelkar11/implementing-text-overflow-and-show-more-less-in-html-css-70c9a2baf58b
// element ของข้อความยาว และลิงก์ See More
const content = document.getElementById("content");
const text = document.getElementById("text");
const expandLink = document.getElementById("expand-link");

// Detect whether text is overflowing
// scrollHeight = ความสูงจริงของข้อความ, clientHeight = ความสูงที่โชว์อยู่
// ข้อความยาวเกินกล่อง -> แสดงลิงก์ See More, ไม่เกิน -> ซ่อน
if (text.scrollHeight > text.clientHeight) {
    expandLink.style.display = "inline";
} else {
    expandLink.style.display = "none";
}

// collapse ...https://www.w3schools.com/howto/howto_js_collapsible.asp

// <!-- just something i do for fun, and idea of collapse
// <button type="button" class="open_tab">+</button>
// <div class="content">
//     <div class="gametab_card">
//         <button class="no_link_style gametab_btn">
//             <img src="../images/manager1.png" class="gametab_img"
//                 alt="preview">serve</button>
//         <button class="no_link_style gametab_btn">
//             <img src="../images/manager1.png" class="gametab_img"
//                 alt="preview">game</button>
//     </div>
// </div>   -->