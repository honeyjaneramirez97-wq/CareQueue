
// ======================================
// CAREQUEUE CLINIC STAFF DASHBOARD
// ======================================

// ======================================
// USER ACCOUNT AND PROFILE
// ======================================

let currentUser = JSON.parse(
    localStorage.getItem("careQueueCurrentUser") || "null"
);

function getAccounts() {
    return JSON.parse(
        localStorage.getItem("careQueueAccounts") || "[]"
    );
}

function saveAccounts(accounts) {
    localStorage.setItem(
        "careQueueAccounts",
        JSON.stringify(accounts)
    );
}

// Find the logged-in staff account
function findCurrentAccount() {
    if (!currentUser) return null;

    const accounts = getAccounts();

    return accounts.find(function (account) {
        return account.email &&
            currentUser.email &&
            account.email.toLowerCase() === currentUser.email.toLowerCase() &&
            account.role === currentUser.role;
    }) || null;
}

// Display staff profile
function displayProfile() {

    if (!currentUser || currentUser.role !== "Clinic Staff") {
        return;
    }

    const account = findCurrentAccount();

    const fullName =
        currentUser.fullname ||
        (account && account.fullname) ||
        "Clinic Staff";

    const email =
        currentUser.email ||
        (account && account.email) ||
        "";

    const username =
        currentUser.username ||
        (account && account.username) ||
        "";

    const role = currentUser.role;
    const status =
        currentUser.status ||
        (account && account.status) ||
        "Active";

    const firstLetter =
        fullName.trim().charAt(0).toUpperCase() || "S";

    // Topbar
    const displayUserName = document.getElementById("displayUserName");
    const displayUserRole = document.getElementById("displayUserRole");
    const userAvatar = document.getElementById("userAvatar");

    if (displayUserName) displayUserName.textContent = fullName;
    if (displayUserRole) displayUserRole.textContent = role;
    if (userAvatar) userAvatar.textContent = firstLetter;

    // Welcome message
    const welcomeName = document.getElementById("welcomeName");

    if (welcomeName) {
        welcomeName.textContent = "Welcome, " + fullName + "!";
    }

    // Profile display
    const profileDisplayName = document.getElementById("profileDisplayName");
    const profileDisplayRole = document.getElementById("profileDisplayRole");
    const profileAvatar = document.getElementById("profileAvatar");
    const profileRole = document.getElementById("profileRole");
    const profileStatus = document.getElementById("profileStatus");

    if (profileDisplayName) profileDisplayName.textContent = fullName;
    if (profileDisplayRole) profileDisplayRole.textContent = role;
    if (profileAvatar) profileAvatar.textContent = firstLetter;
    if (profileRole) profileRole.textContent = role;
    if (profileStatus) profileStatus.textContent = status;

    // Editable input fields
    const fullNameInput = document.getElementById("profileFullName");
    const emailInput = document.getElementById("profileEmail");
    const usernameInput = document.getElementById("profileUsername");

    if (fullNameInput) fullNameInput.value = fullName;
    if (emailInput) emailInput.value = email;
    if (usernameInput) usernameInput.value = username;
}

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

// Edit button
if (editProfileBtn) {

    editProfileBtn.addEventListener("click", function () {

        if (!currentUser || !findCurrentAccount()) {
            alert("Unable to find your account. Please sign in again.");
            return;
        }

        displayProfile();

        if (profilePassword) {
            profilePassword.value = "";
        }

        setProfileEditing(true);
    });
}

// Cancel button
if (cancelProfileBtn) {

    cancelProfileBtn.addEventListener("click", function () {

        displayProfile();

        if (profilePassword) {
            profilePassword.value = "";
        }

        setProfileEditing(false);
    });
}

// Save profile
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
            alert("Please complete all required fields.");
            return;
        }

        const accounts = getAccounts();

        // Find current account
        const accountIndex = accounts.findIndex(function (account) {
            return account.email &&
                currentUser.email &&
                account.email.toLowerCase() === currentUser.email.toLowerCase() &&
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

        // Validate password if provided
        if (newPassword && newPassword.length < 6) {
            alert("Your new password must contain at least 6 characters.");
            return;
        }

        // Update account
        accounts[accountIndex].fullname = newFullName;
        accounts[accountIndex].username = newUsername;
        accounts[accountIndex].email = newEmail;

        if (newPassword) {
            accounts[accountIndex].password = newPassword;
        }

        saveAccounts(accounts);

        // Update current session
        currentUser.fullname = newFullName;
        currentUser.username = newUsername;
        currentUser.email = newEmail;

        localStorage.setItem(
            "careQueueCurrentUser",
            JSON.stringify(currentUser)
        );

        // Update display
        displayProfile();

        profilePassword.value = "";
        setProfileEditing(false);

        alert("Your profile has been updated successfully!");
    });
}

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
// APPOINTMENT MANAGEMENT
// ======================================

const appointmentTable = document.getElementById("appointmentTable");

if (appointmentTable) {

    appointmentTable.addEventListener("click", function (event) {

        const button = event.target.closest('[data-action="complete"]');

        if (!button) return;

        const row = button.closest("tr");
        const statusCell = row.querySelector("td:nth-child(4)");

        if (statusCell.textContent.trim() === "Completed") return;

        const confirmComplete = confirm(
            "Mark this appointment as completed?"
        );

        if (confirmComplete) {

            statusCell.innerHTML =
                '<span class="status completed">Completed</span>';

            const finishedLabel = document.createElement("span");
            finishedLabel.className = "muted-text";
            finishedLabel.textContent = "Finished";

            button.replaceWith(finishedLabel);

            updateStatistics();
        }
    });
}

// ======================================
// UPDATE STATISTICS
// ======================================

function updateStatistics() {

    if (!appointmentTable) return;

    const rows = appointmentTable.querySelectorAll("tr");

    let completed = 0;

    rows.forEach(function (row) {

        const statusCell = row.querySelector("td:nth-child(4)");

        if (
            statusCell &&
            statusCell.textContent.trim() === "Completed"
        ) {
            completed++;
        }
    });

    const completedElement =
        document.getElementById("completedConsultations");

    const waitingElement =
        document.getElementById("waitingPatients");

    if (completedElement) {
        completedElement.textContent = completed;
    }

    if (waitingElement) {
        waitingElement.textContent = rows.length - completed;
    }
}

// ======================================
// QUEUE MANAGEMENT DEMO
// ======================================

const nextPatientButton = document.getElementById("nextPatientButton");
const queueTable = document.getElementById("queueTable");

if (nextPatientButton && queueTable) {

    nextPatientButton.addEventListener("click", function () {

        const rows = queueTable.querySelectorAll("tr");
        let nextRow = null;

        rows.forEach(function (row) {

            const status = row.querySelector("td:last-child")
                .textContent.trim();

            if (!nextRow && status === "Waiting") {
                nextRow = row;
            }
        });

        if (!nextRow) {
            alert("There are no more waiting patients.");
            return;
        }

        const oldServingRow = Array.from(rows).find(function (row) {
            return row.querySelector("td:last-child")
                .textContent.trim() === "Serving";
        });

        if (oldServingRow) {
            oldServingRow.querySelector("td:last-child").innerHTML =
                '<span class="status completed">Completed</span>';
        }

        nextRow.querySelector("td:last-child").innerHTML =
            '<span class="status confirmed">Serving</span>';

        const queueNumber = nextRow.cells[0].textContent;
        const patientName = nextRow.cells[1].textContent;

        document.getElementById("currentQueue").textContent = queueNumber;
        document.getElementById("currentPatient").textContent = patientName;

        const followingRow = Array.from(rows).find(function (row) {
            return row.querySelector("td:last-child")
                .textContent.trim() === "Waiting";
        });

        document.getElementById("nextQueue").textContent =
            followingRow ? followingRow.cells[0].textContent : "None";

        alert("Now serving: " + patientName + " (" + queueNumber + ")");
    });
}

// ======================================
// WALK-IN REGISTRATION DEMO
// ======================================

const walkinForm = document.getElementById("walkinForm");
let nextWalkinNumber = 27;

if (walkinForm && queueTable) {

    walkinForm.addEventListener("submit", function (event) {

        event.preventDefault();

        const patientName =
            document.getElementById("patientName").value.trim();

        const service =
            document.getElementById("walkinService").value;

        if (!patientName || !service) {
            alert("Please complete all fields.");
            return;
        }

        const queueNumber =
            "A-" + String(nextWalkinNumber).padStart(3, "0");

        const newRow = queueTable.insertRow();

        newRow.innerHTML = `
            <td>${queueNumber}</td>
            <td></td>
            <td></td>
            <td><span class="status waiting-status">Waiting</span></td>
        `;

        newRow.cells[1].textContent = patientName;
        newRow.cells[2].textContent = service;

        nextWalkinNumber++;

        const totalElement =
            document.getElementById("totalAppointments");

        const waitingElement =
            document.getElementById("waitingPatients");

        if (totalElement) {
            totalElement.textContent =
                Number(totalElement.textContent) + 1;
        }

        if (waitingElement) {
            waitingElement.textContent =
                Number(waitingElement.textContent) + 1;
        }

        alert(
            "Walk-in patient registered!\n\n" +
            "Patient: " + patientName +
            "\nService: " + service +
            "\nQueue Number: " + queueNumber +
            "\n\nDemo only. This information is not saved permanently."
        );

        walkinForm.reset();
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
