const rolePreview = document.getElementById("role-preview");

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


const available = [
    "Reading", "Cooking", "Anime",
    "Gaming", "Music", "Travel",
    "Art", "Photography"
];

// Load previously saved interests
let selected = JSON.parse(localStorage.getItem("selectedInterests")) 
    || ["Baking", "Gaming", "Music"];

const selectedBox = document.getElementById("selected-interests");
const availableBox = document.getElementById("available-interests");

// Display selected interests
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

// Display available interests
function showAvailable() {
    availableBox.innerHTML = "";

    available.forEach(interest => {
        availableBox.innerHTML += `
            <label>
                <input type="checkbox"
                    value="${interest}"
                    ${selected.includes(interest) ? "checked" : ""}>
                ${interest}
            </label>
        `;
    });
}

// Select or deselect available interests
availableBox.addEventListener("change", function(event) {
    const interest = event.target.value;

    if (event.target.checked) {
        if (!selected.includes(interest)) {
            selected.push(interest);
        }
    } else {
        selected = selected.filter(item => item !== interest);
    }
    showSelected();
    showAvailable();
});

// Remove selected interests by clicking them
selectedBox.addEventListener("click", function(event) {
    const button = event.target.closest(".interest-tag");

    if (!button) return;

    selected = selected.filter(
        item => item !== button.dataset.interest
    );

    showSelected();
    showAvailable();
});

// Add custom interest
document.getElementById("add-interest").addEventListener("click", function() {
    const input = document.getElementById("custom-interest");
    const interest = input.value.trim();

    if (interest && !selected.includes(interest)) {
        selected.push(interest);
        input.value = "";

        showSelected();
    }
});

// Initial display
showSelected();
showAvailable();

// Confirm interests
document.getElementById("confirm-interests").addEventListener("click", function() {
    saveInterests();

    alert("Interests updated!");
    window.location.href = "myprofile.html";
});

// Save selected interests
function saveInterests() {
    localStorage.setItem("selectedInterests", JSON.stringify(selected));
}