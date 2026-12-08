// =====================================================================
// editprofile.js - หน้า Edit Profile
// =====================================================================

// หน้า Edit Profile: ชื่อที่โชว์ / Role / Drinks (ฟอร์มบน) และ Interests (ส่วนล่าง)
// element หลักของฟอร์มด้านบน + rolePic: รูปตามโรล
const rolePreview = document.getElementById("role-preview");
const rolePic = role => (role === "maid" ? "../images/maid.png" : "../images/master.png");
const usernameInput = document.getElementById("username");
const editProfileForm = document.getElementById("editProfileForm");

// โหลดชื่อปัจจุบัน (display_name) มาใส่ในช่อง Username ตอนเปิดหน้า
// ตอนเปิดหน้า: ดึงข้อมูลบัญชีมาเติมฟอร์ม (ชื่อ, Role, Drinks)
// (async () => { ... })() = ฟังก์ชันที่สร้างแล้วเรียกทันที เพื่อใช้ await ได้
(async () => {
    const me = await window.okaeriGetMe();
    if (!me) return;
    usernameInput.value = me.display_name || me.username;

    // ติ๊ก Role ปัจจุบันของบัญชี + เปลี่ยนรูปตัวอย่างให้ตรง
    const current = document.querySelector(`input[name="role"][value="${me.role === "maid" ? "maid" : "master"}"]`);
    if (current) {
        current.checked = true;
        rolePreview.src = rolePic(current.value);
    }

    // ติ๊ก Drinks ที่เคยเลือกไว้
    (me.favCup || []).forEach(value => {
        const box = document.querySelector(`input[name="cup"][value="${value}"]`);
        if (box) box.checked = true;
    });
})();

// กด Confirm -> บันทึกชื่อใหม่ (display_name) ไป server, ไม่เปลี่ยน username ที่ใช้ login
editProfileForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const newName = usernameInput.value.trim();
    if (!newName) {
        alert("กรุณากรอกชื่อ");
        return;
    }

    const roleInput = document.querySelector('input[name="role"]:checked');
    const selectedRole = roleInput ? roleInput.value : undefined;

    try {
        // POST /api/profile: ส่งชื่อ Role และ Drinks ที่เลือกไปบันทึก
        const res = await fetch("/api/profile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                display_name: newName,
                role: selectedRole,
                favCup: getSelectedCups()
            })
        });
        const data = await res.json();

        if (!res.ok) {
            alert(data.error || "บันทึกไม่สำเร็จ");
            return;
        }

        alert("บันทึกโปรไฟล์เรียบร้อย");
        window.location.href = "myprofile.html";
    } catch (err) {
        console.error(err);
        alert("เชื่อมต่อ server ไม่ได้");
    }
});

// เลือก Role -> เปลี่ยนรูปตัวอย่าง
document.querySelectorAll('input[name="role"]').forEach(radio => {
    radio.addEventListener("change", () => { rolePreview.src = rolePic(radio.value); });
});

// Drinks เลือกได้สูงสุด 3
document.querySelectorAll('input[name="cup"]').forEach(cup => {
    cup.addEventListener("change", () => {
        if (getSelectedCups().length > 3) {
            cup.checked = false;
            alert("You can select a maximum of 3 cups!");
        }
    });
});
// getSelectedCups: คืนรายการ value ของ Drinks ที่ติ๊กอยู่ เช่น ["cup1","cup3"]
function getSelectedCups() {
    return [...document.querySelectorAll('input[name="cup"]:checked')]
        .map(cup => cup.value);
}


// ---------- Interests ----------
// รายการ Interests ที่มีให้เลือกพื้นฐาน
const available = [
    "Reading", "Cooking", "Anime",
    "Gaming", "Music", "Travel",
    "Art", "Photography"
];

// Interests ของบัญชี: โหลดจาก DB (เดิมเก็บใน localStorage เลยเหมือนกันทุกบัญชีในเครื่อง)
let selected = [];
let savedSelected = []; // ค่าที่บันทึกไว้ล่าสุด ใช้ตอนกด Reset

const selectedBox = document.getElementById("selected-interests");
const availableBox = document.getElementById("available-interests");

// ข้างบน = ที่เลือกไว้ (กด × เอาออก), ข้างล่าง = Available เฉพาะที่ยังไม่ได้เลือก
// escapeHtml (จาก auth.js) กัน Interest ที่พิมพ์เองถูกตีความเป็นโค้ด HTML
function refreshInterests() {
    selectedBox.innerHTML = selected.map(i =>
        `<button type="button" class="interest-tag" data-interest="${escapeHtml(i)}">${escapeHtml(i)} ×</button>`).join("");
    availableBox.innerHTML = available.filter(i => !selected.includes(i)).map(i =>
        `<label><input type="checkbox" value="${i}"> ${i}</label>`).join("");
}

// กดอันใน Available -> ย้ายขึ้นไปข้างบน
// ใช้ event delegation (ดักที่กล่องแม่) เพราะ checkbox ถูกสร้างใหม่ทุกครั้งที่ refreshInterests
availableBox.addEventListener("change", function(event) {
    const interest = event.target.value;
    if (interest && !selected.includes(interest)) {
        selected.push(interest);
    }
    refreshInterests();
});

// กด × ข้างบน -> เอาออก (ถ้าเป็นอันใน Available จะกลับลงไปข้างล่าง)
selectedBox.addEventListener("click", function(event) {
    const button = event.target.closest(".interest-tag");
    if (!button) return;

    selected = selected.filter(item => item !== button.dataset.interest);
    refreshInterests();
});

// เพิ่ม Interest เอง
document.getElementById("add-interest").addEventListener("click", function() {
    const input = document.getElementById("custom-interest");
    const interest = input.value.trim();

    if (interest && !selected.includes(interest)) {
        selected.push(interest);
        input.value = "";
        refreshInterests();
    }
});

// Reset -> กลับเป็นค่าที่บันทึกไว้ล่าสุด
document.getElementById("reset-interests").addEventListener("click", function() {
    selected = [...savedSelected];
    refreshInterests();
});

// Confirm -> บันทึกลง DB
document.getElementById("confirm-interests").addEventListener("click", async function() {
    try {
        // POST /api/interests: บันทึกรายการที่เลือกลง DB
        const res = await fetch("/api/interests", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ interests: selected })
        });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || "บันทึกไม่สำเร็จ");
            return;
        }
        alert("Interests updated!");
        window.location.href = "myprofile.html";
    } catch (err) {
        console.error(err);
        alert("เชื่อมต่อ server ไม่ได้");
    }
});

// โหลดค่าเริ่มต้นจาก DB
(async () => {
    try {
        const res = await fetch("/api/interests");
        if (res.ok) {
            savedSelected = await res.json();
            selected = [...savedSelected];
        }
    } catch (err) {
        console.error(err);
    }
    refreshInterests();
})();
