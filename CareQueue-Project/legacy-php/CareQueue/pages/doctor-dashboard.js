
const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");

// MOBILE SIDEBAR
menuButton.addEventListener("click", function () {
    sidebar.classList.toggle("show");
});

// NAVIGATION
document.querySelectorAll(".nav-link").forEach(function (link) {
    link.addEventListener("click", function () {
        document.querySelectorAll(".nav-link").forEach(function (item) {
            item.classList.remove("active");
        });

        this.classList.add("active");
        sidebar.classList.remove("show");
    });
});

// ==============================
// DOCTOR PROFILE MANAGEMENT
// ==============================

const currentUser = JSON.parse(
    localStorage.getItem("careQueueCurrentUser") || "null"
);

const profileForm = document.getElementById("profileForm");
const editProfileBtn = document.getElementById("editProfileBtn");
const cancelProfileBtn = document.getElementById("cancelProfileBtn");
const profileActions = document.getElementById("profileActions");

const profileFullName = document.getElementById("profileFullName");
const profileUsername = document.getElementById("profileUsername");
const profileEmail = document.getElementById("profileEmail");
const profilePassword = document.getElementById("profilePassword");
const profileRole = document.getElementById("profileRole");
const profileStatus = document.getElementById("profileStatus");

const profileInputs = [
    profileFullName,
    profileUsername,
    profileEmail,
    profilePassword
];

function getAccounts() {
    return JSON.parse(localStorage.getItem("careQueueAccounts") || "[]");
}

function saveAccounts(accounts) {
    localStorage.setItem("careQueueAccounts", JSON.stringify(accounts));
}

function findCurrentAccount(accounts) {
    if (!currentUser || currentUser.role !== "Doctor") {
        return -1;
    }

    return accounts.findIndex(function (account) {
        return account.email.toLowerCase() === currentUser.email.toLowerCase()
            && account.role === "Doctor";
    });
}

function displayDoctorProfile() {
    if (!currentUser || currentUser.role !== "Doctor") {
        alert("Doctor account information not found. Please log in again.");
        window.location.href = "../index.html";
        return;
    }

    const accounts = getAccounts();
    const accountIndex = findCurrentAccount(accounts);

    if (accountIndex === -1) {
        alert("Doctor account not found. Please log in again.");
        window.location.href = "../index.html";
        return;
    }

    const account = accounts[accountIndex];
    const fullname = account.fullname || currentUser.fullname || "Doctor";
    const username = account.username || currentUser.username || "";
    const email = account.email || currentUser.email || "";
    const role = account.role || "Doctor";
    const status = account.status || "Active";
    const firstLetter = fullname.charAt(0).toUpperCase();

    document.getElementById("displayUserName").textContent = fullname;
    document.getElementById("displayUserRole").textContent = "Doctor Account";
    document.getElementById("userAvatar").textContent = firstLetter;

    document.getElementById("welcomeName").textContent =
        "Welcome, " + fullname + "!";

    document.getElementById("profileAvatar").textContent = firstLetter;
    document.getElementById("profileDisplayName").textContent = fullname;
    document.getElementById("profileDisplayRole").textContent =
        role.toUpperCase() + " ACCOUNT";

    profileFullName.value = fullname;
    profileUsername.value = username;
    profileEmail.value = email;
    profilePassword.value = "";
    profileRole.value = role;
    profileStatus.value = status;
}

function setProfileEditMode(enabled) {
    profileInputs.forEach(function (input) {
        input.disabled = !enabled;
    });

    profileActions.style.display = enabled ? "flex" : "none";
    editProfileBtn.style.display = enabled ? "none" : "inline-block";
}

editProfileBtn.addEventListener("click", function () {
    setProfileEditMode(true);
    profileFullName.focus();
});

cancelProfileBtn.addEventListener("click", function () {
    displayDoctorProfile();
    setProfileEditMode(false);
});

profileForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const fullname = profileFullName.value.trim();
    const username = profileUsername.value.trim();
    const email = profileEmail.value.trim().toLowerCase();
    const password = profilePassword.value;

    if (!fullname || !username || !email) {
        alert("Please complete all required profile fields.");
        return;
    }

    if (password && password.length < 6) {
        alert("New password must contain at least 6 characters.");
        return;
    }

    const accounts = getAccounts();
    const accountIndex = findCurrentAccount(accounts);

    if (accountIndex === -1) {
        alert("Your account could not be found.");
        return;
    }

    // CHECK DUPLICATE USERNAME AND EMAIL
    const duplicateAccount = accounts.some(function (account, index) {
        if (index === accountIndex) return false;

        return account.username.toLowerCase() === username.toLowerCase()
            || account.email.toLowerCase() === email;
    });

    if (duplicateAccount) {
        alert("Username or email address is already being used by another account.");
        return;
    }

    // UPDATE ACCOUNT
    accounts[accountIndex].fullname = fullname;
    accounts[accountIndex].username = username;
    accounts[accountIndex].email = email;

    if (password) {
        accounts[accountIndex].password = password;
    }

    saveAccounts(accounts);

    // UPDATE CURRENT LOGIN SESSION
    const updatedUser = {
        ...currentUser,
        fullname: fullname,
        username: username,
        email: email,
        role: "Doctor"
    };

    localStorage.setItem(
        "careQueueCurrentUser",
        JSON.stringify(updatedUser)
    );

    Object.assign(currentUser, updatedUser);

    displayDoctorProfile();
    setProfileEditMode(false);

    alert("Profile updated successfully!");
});

// LOAD PROFILE
displayDoctorProfile();
setProfileEditMode(false);


// ==============================
// VIEW PATIENT
// ==============================

const patientTable = document.getElementById("patientTable");
const patientSelect = document.getElementById("consultationPatient");

patientTable.addEventListener("click", function (event) {
    const button = event.target.closest(".view-button");

    if (!button) return;

    const row = button.closest("tr");
    const patientName = row.cells[0].textContent;

    patientSelect.value = patientName;

    document.getElementById("consultations").scrollIntoView({
        behavior: "smooth"
    });
});


// ==============================
// UPDATE CONSULTATION STATUS
// ==============================

const consultationForm = document.getElementById("consultationForm");

consultationForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const patientName = patientSelect.value;
    const newStatus = document.getElementById("consultationStatus").value;

    if (!patientName || !newStatus) {
        alert("Please select a patient and consultation status.");
        return;
    }

    const rows = patientTable.querySelectorAll("tr");
    let selectedRow = null;

    rows.forEach(function (row) {
        if (row.cells[0].textContent.trim() === patientName) {
            selectedRow = row;
        }
    });

    if (!selectedRow) {
        alert("Patient record not found.");
        return;
    }

    const statusCell = selectedRow.cells[3];

    if (statusCell.textContent.trim() === "Completed") {
        alert("This consultation is already completed.");
        return;
    }

    if (newStatus === "Completed") {
        statusCell.innerHTML =
            '<span class="status completed">Completed</span>';
    } else {
        statusCell.innerHTML =
            '<span class="status serving">In Progress</span>';
    }

    updateDoctorStatistics();

    alert(
        "Consultation status updated!\n\n" +
        "Patient: " + patientName +
        "\nStatus: " + newStatus
    );

    consultationForm.reset();
});


// ==============================
// UPDATE DASHBOARD COUNTS
// ==============================

function updateDoctorStatistics() {
    const rows = patientTable.querySelectorAll("tr");

    let waiting = 0;
    let completed = 0;

    rows.forEach(function (row) {
        const status = row.cells[3].textContent.trim();

        if (status === "Waiting") waiting++;
        if (status === "Completed") completed++;
    });

    document.getElementById("totalPatients").textContent = rows.length;
    document.getElementById("waitingCount").textContent = waiting;
    document.getElementById("completedCount").textContent = completed;
}

updateDoctorStatistics();


// ==============================
// LOGOUT
// ==============================

document.getElementById("logoutButton").addEventListener("click", function () {
    if (confirm("Are you sure you want to sign out?")) {
        localStorage.removeItem("careQueueRole");
        localStorage.removeItem("careQueueCurrentUser");
        window.location.href = "../index.html";
    }
});
