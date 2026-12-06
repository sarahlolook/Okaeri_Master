const rolePreview = document.getElementById("role-preview");
const usernameInput = document.getElementById("username");
const editProfileForm = document.getElementById("editProfileForm");

// โหลดชื่อปัจจุบัน (display_name) มาใส่ในช่อง Username ตอนเปิดหน้า
(async () => {
    const me = await window.okaeriGetMe();
    if (!me) return;
    usernameInput.value = me.display_name || me.username;

    // ติ๊ก Role ปัจจุบันของบัญชี + เปลี่ยนรูปตัวอย่างให้ตรง
    const current = document.querySelector(`input[name="role"][value="${me.role === "maid" ? "maid" : "master"}"]`);
    if (current) {
        current.checked = true;
        rolePreview.src = current.value === "maid" ? "../images/maid.png" : "../images/master.png";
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

        // ให้ปุ่มสลับ Role บน navbar (roleswitch.js) ตรงกับ Role ใหม่ด้วย
        if (data.user && data.user.role) {
            localStorage.setItem("userRole", data.user.role === "maid" ? "Maid" : "Master");
        }

        alert("บันทึกโปรไฟล์เรียบร้อย");
        window.location.href = "myprofile.html";
    } catch (err) {
        console.error(err);
        alert("เชื่อมต่อ server ไม่ได้");
    }
});

// Get all role radio buttons
const roleOptions = document.querySelectorAll('input[name="role"]');

roleOptions.forEach(role => {

    role.addEventListener("change", function() {

        if (this.value === "master") {
            rolePreview.src = "../images/master.png";
        }

        else if (this.value === "maid") {
            rolePreview.src = "../images/maid.png";
        }

    });

});
// Get all Drinks buttons
let selectedCups = [];
let savedCups = [];

const cupOptions = document.querySelectorAll('input[name="cup"]');

// Maximum 3 cups
cupOptions.forEach(cup => {
    cup.addEventListener("change", function() {

        const checkedCups = document.querySelectorAll('input[name="cup"]:checked');

        if (checkedCups.length > 3) {
            this.checked = false;
            alert("You can select a maximum of 3 cups!");
        }

    });
});
function getSelectedCups() {
    return [...document.querySelectorAll('input[name="cup"]:checked')]
        .map(cup => cup.value);
}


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

// แสดง Interest ที่เลือกไว้ (กด × เพื่อเอาออก)
function showSelected() {
    selectedBox.innerHTML = "";

    selected.forEach(interest => {
        selectedBox.innerHTML += `
            <button type="button" class="interest-tag"
                data-interest="${interest}">
                ${interest} ×
            </button>
        `;
    });
}

// แสดง Available Interests เฉพาะอันที่ยังไม่ได้เลือก (เลือกแล้วจะย้ายขึ้นไปข้างบน)
function showAvailable() {
    availableBox.innerHTML = "";

    available
        .filter(interest => !selected.includes(interest))
        .forEach(interest => {
            availableBox.innerHTML += `
                <label>
                    <input type="checkbox" value="${interest}">
                    ${interest}
                </label>
            `;
        });
}

function refreshInterests() {
    showSelected();
    showAvailable();
}

// กดอันใน Available -> ย้ายขึ้นไปข้างบน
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
