let currentRole = localStorage.getItem("userRole") || "Master";

const roleSwitches = document.querySelectorAll(".roleSwitch");

function updateRoleButton() {
    roleSwitches.forEach(button => {
          button.textContent = currentRole;
    });
}

updateRoleButton();

roleSwitches.forEach(button => {
    button.addEventListener("click", function() {
        currentRole = currentRole === "Master" ? "Maid" : "Master";

        localStorage.setItem("userRole", currentRole);
        updateRoleButton();
    });
});