
// ======================================
// CAREQUEUE PATIENT DASHBOARD
// ======================================

// Get logged-in user
let currentUser = JSON.parse(
    localStorage.getItem("careQueueCurrentUser") || "null"
);

// Get all registered accounts
function getAccounts() {
    return JSON.parse(
        localStorage.getItem("careQueueAccounts") || "[]"
    );
}

// Save all accounts
function saveAccounts(accounts) {
    localStorage.setItem(
        "careQueueAccounts",
        JSON.stringify(accounts)
    );
}

// ======================================
// DISPLAY USER PROFILE
// ======================================

function displayProfile() {

    if (!currentUser || currentUser.role !== "Patient") {
        return;
    }

    const fullName = currentUser.fullname || "Patient User";
    const email = currentUser.email || "No email available";
    const username = currentUser.username || "Not available";
    const role = currentUser.role || "Patient";
    const firstLetter = fullName.trim().charAt(0).toUpperCase() || "P";

    // Upper-right profile
    const displayUserName = document.getElementById("displayUserName");
    const displayUserRole = document.getElementById("displayUserRole");
    const userAvatar = document.getElementById("userAvatar");

    if (displayUserName) displayUserName.textContent = fullName;
    if (displayUserRole) displayUserRole.textContent = role;
    if (userAvatar) userAvatar.textContent = firstLetter;

    // Welcome message
    const welcomeName = document.getElementById("welcomeName");

    if (welcomeName) {
        welcomeName.textContent = "Hello, " + fullName + "! 👋";
    }

    // Profile information
    const profileElements = {
        profileDisplayName: fullName,
        profileDisplayRole: role,
        profileAvatar: firstLetter,
        profileRole: role,
        profileStatus: currentUser.status || "Active"
    };

    Object.keys(profileElements).forEach(function (id) {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = profileElements[id];
        }
    });

    // Profile input fields
    const fullNameInput = document.getElementById("profileFullName");
    const emailInput = document.getElementById("profileEmail");
    const usernameInput = document.getElementById("profileUsername");

    if (fullNameInput) fullNameInput.value = fullName;
    if (emailInput) emailInput.value = email;
    if (usernameInput) usernameInput.value = username;
}

// Initial display
displayProfile();

// ======================================
// EDIT PROFILE
// ======================================

const editProfileBtn = document.getElementById("editProfileBtn");
const profileForm = document.getElementById("profileForm");
const cancelProfileBtn = document.getElementById("cancelProfileBtn");
const profileActions = document.getElementById("profileActions");

const profileFullName = document.getElementById("profileFullName");
const profileUsername = document.getElementById("profileUsername");
const profileEmail = document.getElementById("profileEmail");
const profilePassword = document.getElementById("profilePassword");

function setProfileEditing(enabled) {

    if (profileFullName) profileFullName.disabled = !enabled;
    if (profileUsername) profileUsername.disabled = !enabled;
    if (profileEmail) profileEmail.disabled = !enabled;
    if (profilePassword) profilePassword.disabled = !enabled;

    if (profileActions) {
        profileActions.style.display = enabled ? "flex" : "none";
    }

    if (editProfileBtn) {
        editProfileBtn.style.display = enabled ? "none" : "inline-block";
    }
}

// Open edit mode
if (editProfileBtn) {

    editProfileBtn.addEventListener("click", function () {

        if (!currentUser) {
            alert("Unable to load your account information.");
            return;
        }

        displayProfile();

        if (profilePassword) {
            profilePassword.value = "";
        }

        setProfileEditing(true);
    });
}

// Cancel editing
if (cancelProfileBtn) {

    cancelProfileBtn.addEventListener("click", function () {

        displayProfile();

        if (profilePassword) {
            profilePassword.value = "";
        }

        setProfileEditing(false);
    });
}

// Save profile changes
if (profileForm) {

    profileForm.addEventListener("submit", function (event) {

        event.preventDefault();

        if (!currentUser) {
            alert("Unable to identify your account. Please sign in again.");
            return;
        }

        const newFullName = profileFullName.value.trim();
        const newUsername = profileUsername.value.trim();
        const newEmail = profileEmail.value.trim().toLowerCase();
        const newPassword = profilePassword.value;

        // Required field validation
        if (!newFullName || !newUsername || !newEmail) {
            alert("Please complete all required profile fields.");
            return;
        }

        // Get registered accounts
        const accounts = getAccounts();

        // Find current account
        const accountIndex = accounts.findIndex(function (account) {
            return account.email.toLowerCase() ===
                currentUser.email.toLowerCase() &&
                account.role === currentUser.role;
        });

        if (accountIndex === -1) {
            alert("Your account could not be found. Please sign in again.");
            return;
        }

        // Check duplicate username or email
        const duplicateAccount = accounts.some(function (account, index) {

            if (index === accountIndex) {
                return false;
            }

            const sameUsername =
                (account.username || "").toLowerCase() ===
                newUsername.toLowerCase();

            const sameEmail =
                (account.email || "").toLowerCase() ===
                newEmail;

            return sameUsername || sameEmail;
        });

        if (duplicateAccount) {
            alert("Username or email address is already being used by another account.");
            return;
        }

        // Password validation (only if entered)
        if (newPassword && newPassword.length < 6) {
            alert("Your new password must contain at least 6 characters.");
            return;
        }

        // Update registered account
        accounts[accountIndex].fullname = newFullName;
        accounts[accountIndex].username = newUsername;
        accounts[accountIndex].email = newEmail;

        // Change password only if entered
        if (newPassword) {
            accounts[accountIndex].password = newPassword;
        }

        // Save accounts
        saveAccounts(accounts);

        // Update logged-in user information
        currentUser.fullname = newFullName;
        currentUser.username = newUsername;
        currentUser.email = newEmail;

        // Save updated session
        localStorage.setItem(
            "careQueueCurrentUser",
            JSON.stringify(currentUser)
        );

        // Update profile display
        displayProfile();

        // Clear password field
        profilePassword.value = "";

        // Exit editing mode
        setProfileEditing(false);

        alert("Your profile has been updated successfully!");

    });
}

// Profile fields are disabled initially
setProfileEditing(false);

// ======================================
// MOBILE SIDEBAR
// ======================================

const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");

if (menuButton && sidebar) {

    menuButton.addEventListener("click", function () {
        sidebar.classList.toggle("show");
    });
}

// ======================================
// NAVIGATION
// ======================================

document.querySelectorAll(".nav-link").forEach(function (link) {

    link.addEventListener("click", function () {

        document.querySelectorAll(".nav-link").forEach(function (item) {
            item.classList.remove("active");
        });

        this.classList.add("active");

        if (sidebar) {
            sidebar.classList.remove("show");
        }
    });
});

// ======================================
// APPOINTMENT FORM
// ======================================

const bookingForm = document.getElementById("bookingForm");

if (bookingForm) {

    const dateInput = document.getElementById("appointmentDate");

    if (dateInput) {

        // Prevent selecting a past date
        const today = new Date();

        const localDate = new Date(
            today.getTime() - today.getTimezoneOffset() * 60000
        ).toISOString().split("T")[0];

        dateInput.min = localDate;
    }

    bookingForm.addEventListener("submit", function (event) {

        event.preventDefault();

        const service = document.getElementById("service").value;
        const date = dateInput.value;
        const time = document.getElementById("appointmentTime").value;

        alert(
            "Appointment request demo!\n\n" +
            "Service: " + service +
            "\nDate: " + date +
            "\nTime: " + time +
            "\n\nThis is a frontend demonstration only. Your request has not been saved."
        );

        bookingForm.reset();
    });
}

// ======================================
// LOGOUT
// ======================================

const logoutButton = document.getElementById("logoutButton");

if (logoutButton) {

    logoutButton.addEventListener("click", function () {

        const confirmLogout = confirm("Are you sure you want to sign out?");

        if (confirmLogout) {

            localStorage.removeItem("careQueueRole");
            localStorage.removeItem("careQueueCurrentUser");

            window.location.href = "../index.html";
        }
    });
}
