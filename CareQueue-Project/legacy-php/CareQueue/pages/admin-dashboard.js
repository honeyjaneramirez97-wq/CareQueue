
// =====================================
// CAREQUEUE ADMIN DASHBOARD
// =====================================

// HELPER: GET SAVED ACCOUNTS
function getAccounts() {
    try {
        return JSON.parse(localStorage.getItem("careQueueAccounts")) || [];
    } catch (error) {
        return [];
    }
}

// HELPER: SAVE ACCOUNTS
function saveAccounts(accounts) {
    localStorage.setItem("careQueueAccounts", JSON.stringify(accounts));
}

// MOBILE SIDEBAR
const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");

if (menuButton && sidebar) {
    menuButton.addEventListener("click", function () {
        sidebar.classList.toggle("show");
    });
}

// NAVIGATION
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

// HELPER: UPDATE COUNTS
function updateAdminCounts() {
    const users = document.querySelectorAll("#userTable tr").length;

    const services = document.querySelectorAll(
        "#serviceTable tr .active-status"
    ).length;

    document.getElementById("totalUsers").textContent = users;
    document.getElementById("totalServices").textContent = services;
    document.getElementById("reportUsers").textContent = users;
    document.getElementById("reportServices").textContent = services;
}

// HELPER: ADD USER TO TABLE
function addUserToTable(account) {
    const userTable = document.getElementById("userTable");

    // Avoid duplicate rows
    const alreadyDisplayed = Array.from(userTable.rows).some(function (row) {
        return row.cells[1].textContent.toLowerCase() ===
            account.email.toLowerCase();
    });

    if (alreadyDisplayed) return;

    const row = userTable.insertRow();

    row.insertCell().textContent = account.fullname;
    row.insertCell().textContent = account.email;
    row.insertCell().textContent = account.role;

    const statusCell = row.insertCell();
    const status = document.createElement("span");

    status.className = account.status === "Active"
        ? "admin-status active-status"
        : "admin-status inactive-status";

    status.textContent = account.status;

    statusCell.appendChild(status);

    const actionCell = row.insertCell();
    const button = document.createElement("button");

    button.className = "admin-action";
    button.textContent = account.status === "Active"
        ? "Deactivate"
        : "Activate";

    actionCell.appendChild(button);
}

// DISPLAY SAVED ACCOUNTS
function displaySavedAccounts() {
    const accounts = getAccounts();

    accounts.forEach(function (account) {
        if (
            account.role === "Doctor" ||
            account.role === "Clinic Staff"
        ) {
            addUserToTable(account);
        }
    });
}

// =====================================
// ADD DOCTOR / CLINIC STAFF ACCOUNT
// =====================================

const userForm = document.getElementById("userForm");

if (userForm) {
    userForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const name = document.getElementById("newUserName").value.trim();
        const email = document.getElementById("newUserEmail").value.trim().toLowerCase();
        const role = document.getElementById("newUserRole").value;
        const password = document.getElementById("newUserPassword").value;
        const confirmPassword = document.getElementById("confirmUserPassword").value;

        if (!name || !email || !role || !password || !confirmPassword) {
            alert("Please complete all required fields.");
            return;
        }

        // Only authorized staff roles can be created through this form
        if (role !== "Doctor" && role !== "Clinic Staff") {
            alert("Only Doctor and Clinic Staff accounts can be created here.");
            return;
        }

        if (password.length < 6) {
            alert("Password must contain at least 6 characters.");
            return;
        }

        if (password !== confirmPassword) {
            alert("Passwords do not match!");
            return;
        }

        const accounts = getAccounts();

        // Check duplicate email in saved accounts
        const emailExists = accounts.some(function (account) {
            return account.email.toLowerCase() === email;
        });

        // Also check the existing table records
        const emailInTable = Array.from(
            document.querySelectorAll("#userTable tr")
        ).some(function (row) {
            return row.cells[1].textContent.trim().toLowerCase() === email;
        });

        if (emailExists || emailInTable) {
            alert("This email is already registered!");
            return;
        }

        // Create account
        const newAccount = {
            fullname: name,
            username: email,
            email: email,
            password: password,
            role: role,
            status: "Active"
        };

        // Save to shared account storage
        accounts.push(newAccount);
        saveAccounts(accounts);

        // Display new account in User Management
        addUserToTable(newAccount);

        userForm.reset();
        updateAdminCounts();

        alert(
            role + " account created successfully!\n\n" +
            "The user can now log in using their email and password."
        );
    });
}

// =====================================
// ADD CLINIC SERVICE
// =====================================

const serviceForm = document.getElementById("serviceForm");

if (serviceForm) {
    serviceForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const name = document.getElementById("serviceName").value.trim();
        const description = document.getElementById("serviceDescription").value.trim();

        if (!name || !description) {
            alert("Please complete the service information.");
            return;
        }

        const exists = Array.from(
            document.querySelectorAll("#serviceTable tr")
        ).some(function (row) {
            return row.cells[0].textContent.toLowerCase() === name.toLowerCase();
        });

        if (exists) {
            alert("This service already exists.");
            return;
        }

        const row = document.getElementById("serviceTable").insertRow();

        row.insertCell().textContent = name;
        row.insertCell().textContent = description;

        row.insertCell().innerHTML =
            '<span class="admin-status active-status">Available</span>';

        row.insertCell().innerHTML =
            '<button class="admin-action">Disable</button>';

        serviceForm.reset();
        updateAdminCounts();

        alert("Clinic service added successfully (demo only).");
    });
}

// =====================================
// ADD CLINIC SCHEDULE
// =====================================

const scheduleForm = document.getElementById("scheduleForm");

if (scheduleForm) {
    scheduleForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const day = document.getElementById("scheduleDay").value;
        const opening = document.getElementById("openingTime").value;
        const closing = document.getElementById("closingTime").value;

        if (!day || !opening || !closing) {
            alert("Please complete the schedule information.");
            return;
        }

        if (opening >= closing) {
            alert("Closing time must be later than opening time.");
            return;
        }

        const duplicateDay = Array.from(
            document.querySelectorAll("#scheduleTable tr")
        ).some(function (row) {
            return row.cells[0].textContent === day;
        });

        if (duplicateDay) {
            alert("A schedule for this day already exists.");
            return;
        }

        function formatTime(time) {
            const [hour, minute] = time.split(":");
            const date = new Date();

            date.setHours(Number(hour), Number(minute));

            return date.toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit"
            });
        }

        const row = document.getElementById("scheduleTable").insertRow();

        row.insertCell().textContent = day;
        row.insertCell().textContent = formatTime(opening);
        row.insertCell().textContent = formatTime(closing);

        row.insertCell().innerHTML =
            '<button class="admin-action">Remove</button>';

        scheduleForm.reset();

        alert("Clinic schedule added successfully (demo only).");
    });
}

// =====================================
// TABLE ACTIONS
// =====================================

document.addEventListener("click", function (event) {
    const button = event.target.closest(".admin-action");

    if (!button) return;

    const row = button.closest("tr");

    if (!row) return;

    const table = row.closest("table");

    // USER ACTIVATE / DEACTIVATE
    if (table.id === "userTable") {
        const role = row.cells[2].textContent.trim();

        if (role === "Administrator") {
            alert("The system administrator cannot be deactivated here.");
            return;
        }

        const status = row.cells[3].querySelector(".admin-status");
        const isActive = status.classList.contains("active-status");

        const newStatus = isActive ? "Inactive" : "Active";

        status.textContent = newStatus;
        status.classList.toggle("active-status", !isActive);
        status.classList.toggle("inactive-status", isActive);

        button.textContent = isActive ? "Activate" : "Deactivate";

        // Update saved account status
        const email = row.cells[1].textContent.trim().toLowerCase();

        const accounts = getAccounts();

        const account = accounts.find(function (user) {
            return user.email.toLowerCase() === email;
        });

        if (account) {
            account.status = newStatus;
            saveAccounts(accounts);
        }

        updateAdminCounts();
    }

    // ENABLE / DISABLE SERVICE
    else if (table.id === "serviceTable") {
        const status = row.cells[2].querySelector(".admin-status");
        const isActive = status.classList.contains("active-status");

        status.textContent = isActive ? "Unavailable" : "Available";

        status.classList.toggle("active-status", !isActive);
        status.classList.toggle("inactive-status", isActive);

        button.textContent = isActive ? "Enable" : "Disable";

        updateAdminCounts();
    }

    // REMOVE SCHEDULE
    else if (table.id === "scheduleTable") {
        if (confirm("Are you sure you want to remove this schedule?")) {
            row.remove();
        }
    }
});

// =====================================
// PRINT REPORT
// =====================================

const printReport = document.getElementById("printReport");

if (printReport) {
    printReport.addEventListener("click", function () {
        window.print();
    });
}

// =====================================
// LOGOUT
// =====================================

const logoutButton = document.getElementById("logoutButton");

if (logoutButton) {
    logoutButton.addEventListener("click", function () {
        if (confirm("Are you sure you want to sign out?")) {
            localStorage.removeItem("careQueueRole");
            localStorage.removeItem("careQueueCurrentUser");

            window.location.href = "../index.html";
        }
    });
}

// =====================================
// INITIALIZE DASHBOARD
// =====================================

displaySavedAccounts();
updateAdminCounts();
