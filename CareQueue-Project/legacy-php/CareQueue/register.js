
const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const fullname = document.getElementById("fullname").value.trim();
        const username = document.getElementById("username").value.trim();
        const email = document.getElementById("email").value.trim().toLowerCase();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;

        if (!fullname || !username || !email || !password || !confirmPassword) {
            alert("Please complete all required fields.");
            return;
        }

        if (password !== confirmPassword) {
            alert("Passwords do not match!");
            return;
        }

        let accounts = [];

        try {
            accounts = JSON.parse(localStorage.getItem("careQueueAccounts")) || [];
        } catch (error) {
            alert("Unable to read saved accounts. Please check your browser storage.");
            return;
        }

        const usernameExists = accounts.some(account =>
            account.username.toLowerCase() === username.toLowerCase()
        );

        if (usernameExists) {
            alert("Username is already taken!");
            return;
        }

        const emailExists = accounts.some(account =>
            account.email.toLowerCase() === email
        );

        if (emailExists) {
            alert("Email is already registered!");
            return;
        }

        const newAccount = {
            fullname,
            username,
            email,
            password,
            role: "Patient",
            status: "Active"
        };

        accounts.push(newAccount);

        localStorage.setItem("careQueueAccounts", JSON.stringify(accounts));

        alert("Patient account created successfully!");

        window.location.href = "index.php";
    });
}

document.addEventListener("DOMContentLoaded", function () {

    const forgotPassword = document.getElementById("forgotPassword");

    if (forgotPassword) {
        forgotPassword.addEventListener("click", function (event) {
            event.preventDefault();

            alert("Please contact the clinic administrator to reset your password.");
        });
    }

});
