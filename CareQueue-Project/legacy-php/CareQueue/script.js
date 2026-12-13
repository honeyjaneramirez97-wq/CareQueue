
const loginForm = document.getElementById("loginForm");
const roleSelect = document.getElementById("role");
const registerLink = document.getElementById("registerLink");

// Show Create Account only when Patient is selected
if (roleSelect && registerLink) {
    const registerText = registerLink.parentElement;

    function updateRegisterLink() {
        registerText.style.display =
            roleSelect.value === "Patient" ? "block" : "none";
    }

    roleSelect.addEventListener("change", updateRegisterLink);
    updateRegisterLink();

    registerLink.addEventListener("click", function (event) {
        event.preventDefault();

        if (roleSelect.value !== "Patient") {
            alert("Registration is available for Patients only.");
            return;
        }

        window.location.href = "register.php";
    });
}

// Login validation
if (loginForm) {
    loginForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const role = roleSelect.value.trim();
        const email = document.getElementById("email").value
            .trim()
            .toLowerCase();
        const password = document.getElementById("password").value;

        if (!role || !email || !password) {
            alert("Please complete all required fields.");
            return;
        }

        let accounts = [];

        try {
            accounts = JSON.parse(
                localStorage.getItem("careQueueAccounts") || "[]"
            );

            if (!Array.isArray(accounts)) {
                accounts = [];
            }
        } catch (error) {
            alert("Unable to read account records. Please check your saved account data.");
            console.error("Account data error:", error);
            return;
        }

        // Find account using email, password, and selected role
        const account = accounts.find(function (user) {
            const savedEmail = (user.email || "").trim().toLowerCase();
            const savedRole = (user.role || "").trim().toLowerCase();
            const savedStatus = (user.status || "Active").trim().toLowerCase();

            return (
                savedEmail === email &&
                user.password === password &&
                savedRole === role.toLowerCase() &&
                savedStatus === "active"
            );
        });

        if (!account) {
            alert("Invalid email, password, or role. Please check your credentials.");
            return;
        }

        // Save logged-in user information
        localStorage.setItem("careQueueRole", account.role);

        localStorage.setItem(
            "careQueueCurrentUser",
            JSON.stringify({
                fullname: account.fullname,
                email: account.email,
                role: account.role
            })
        );

        alert("Login successful!");

        // Redirect based on user role
        if (account.role === "Patient") {
            window.location.href = "pages/patient-dashboard.html";
        } else if (account.role === "Clinic Staff") {
            window.location.href = "pages/staff-dashboard.html";
        } else if (account.role === "Doctor") {
            window.location.href = "pages/doctor-dashboard.html";
        } else if (account.role === "Administrator") {
            window.location.href = "pages/admin-dashboard.html";
        }
    });
}

// Forgot password
const forgotPassword = document.getElementById("forgotPassword");

if (forgotPassword) {
    forgotPassword.addEventListener("click", function (event) {
        event.preventDefault();
        alert("Forgot password feature will be added later.");
    });
}
