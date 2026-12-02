let pianoContainer = document.getElementsByClassName("piano_container");
const notes = ["C5.ogg", "C5sh.ogg", "D5.ogg", "D5sh.ogg", "E5.ogg", "F5.ogg", "F5sh.ogg",  
"G5.ogg", "G5sh.ogg", "A5.ogg", "A5sh.ogg", "B5.ogg", "C6.ogg"];
const base = "../audio/piano_keys/";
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

    // Thai keyboard
    // Thai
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

window.onload = () => {
    //total: 13 keys (white=8, black=5)
    for(let index= 1; index <= 13; index++) {
        let div = document.createElement("button");

        const noteIndex = index - 1;
        const black_note = notes[index - 1].includes("sh");
        div.classList.add("key", black_note ? "black_key" : "white_key");

        const number = index <=5 ? "0" + index : index;
        div.addEventListener("click", () => {
            new Audio(`${base}${notes[index]}`).play();
        });
        console.log(`${base}${notes[noteIndex]}`);
        pianoContainer[0].appendChild(div);
    }
};
document.addEventListener("click", (event) => {
    const key = event.target.closest(".key");

    if (!key) return;

    const index = Array.from(key.parentElement.children).indexOf(key);
    new Audio(`${base}${notes[index]}`).play();
});
document.addEventListener("keydown", (event) => {
    if (!pianoIsOpen() || event.repeat) return;
    if (event.target.closest("input, textarea")) return;

    const index = keyboardNotes[event.key.toLowerCase()];

    if (index === undefined) return;
    pianoContainer[0].children[index].classList.add("pressed");

    new Audio(`${base}${notes[index]}`).play();
});
document.addEventListener("keyup", (event) => {
    if (!pianoIsOpen()) return;

    const index = keyboardNotes[event.key.toLowerCase()];

    if (index === undefined) return;
    pianoContainer[0].children[index].classList.remove("pressed");
});