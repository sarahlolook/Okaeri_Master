// =====================================================================
// piano.js - เปียโนในหน้าแชท (เล่นเสียงฝั่งเรา / chat.js ส่งโน้ตไปให้อีกฝ่าย)
// =====================================================================

// กล่องที่ใส่คีย์เปียโน (อยู่ใน template #popup_piano)
const pianoContainer = document.getElementsByClassName("piano_container");
// ไฟล์เสียง 13 โน้ต เรียงซ้ายไปขวา (sh = ชาร์ป #) -> index 0-12
const notes = ["C5.ogg", "C5sh.ogg", "D5.ogg", "D5sh.ogg", "E5.ogg", "F5.ogg", "F5sh.ogg",  
"G5.ogg", "G5sh.ogg", "A5.ogg", "A5sh.ogg", "B5.ogg", "C6.ogg"];
// โฟลเดอร์ไฟล์เสียง
const base = "../audio/piano_keys/";
// จับคู่ปุ่มคีย์บอร์ด -> index โน้ต (แถว q-i = คีย์ขาว, แถวตัวเลข = คีย์ดำ)
const keyboardNotes = {
    q: 0,  // C5
    "2": 1,  // C5#
    w: 2,  // D5
    "3": 3,  // D5#
    e: 4,  // E5
    r: 5,  // F5
    "5": 6,  // F5#
    t: 7,  // G5
    "6": 8,  // G5#
    y: 9,  // A5
    "7": 10, // A5#
    u: 11, // B5
    i: 12, // C6

    // แป้นภาษาไทย (ตำแหน่งเดียวกัน)
    "ๆ": 0, "๐": 0,
    "๑": 1, "/": 1,
    "ไ": 2, '"': 2,
    "-": 3, "๒": 3,
    "ฎ": 4, "ำ": 4,
    "พ": 5, "ฑ": 5,
    "๔": 6, "ถ": 6,
    "ะ": 7, "ธ": 7,
    "ู": 8, "ุ": 8,
    "ั": 9, "ํ": 9,
    "฿": 10, "ึ": 10,
    "ี": 11, "๊": 11,
    "ณ": 12, "ร": 12
};

// สร้างคีย์ 13 ตัว (ขาว 8 ดำ 5) ไว้ใน template เปียโน (popup.js คัดลอกไปแสดงตอนเปิด)
// เสียงตอนคลิก/กดคีย์บอร์ดจัดการด้านล่าง เพราะ click ที่ผูกกับปุ่มใน template จะไม่ติดไปกับสำเนา
notes.forEach(note => {
    const key = document.createElement("button");
    key.classList.add("key", note.includes("sh") ? "black_key" : "white_key");
    pianoContainer[0].appendChild(key);
});
// คลิกคีย์ -> หาลำดับคีย์ (index) แล้วเล่นเสียงโน้ตนั้น
document.addEventListener("click", (event) => {
    const key = event.target.closest(".key");

    if (!key) return;

    const index = Array.from(key.parentElement.children).indexOf(key);
    new Audio(`${base}${notes[index]}`).play();
});
// กดคีย์บอร์ดตอนเปิดเปียโน -> เล่นเสียง + ใส่ class pressed (คีย์ยุบ)
// pianoIsOpen มาจาก chat.js, ไม่นับตอนกดค้าง (repeat) และตอนพิมพ์ในช่องข้อความ
document.addEventListener("keydown", (event) => {
    if (!pianoIsOpen() || event.repeat) return;
    if (event.target.closest("input, textarea")) return;

    const index = keyboardNotes[event.key.toLowerCase()];

    if (index === undefined) return;
    pianoContainer[0].children[index].classList.add("pressed");

    new Audio(`${base}${notes[index]}`).play();
});
// ปล่อยปุ่ม -> เอา class pressed ออก
document.addEventListener("keyup", (event) => {
    if (!pianoIsOpen()) return;

    const index = keyboardNotes[event.key.toLowerCase()];

    if (index === undefined) return;
    pianoContainer[0].children[index].classList.remove("pressed");
});