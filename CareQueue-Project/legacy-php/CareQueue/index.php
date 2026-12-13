
<?php
session_start();

require_once __DIR__ . '/config/database.php';

$error = "";
$success = "";

// Registration success message
if (isset($_GET['registered'])) {
    $success = "Registration successful! You can now log in.";
}

// Process login form
if ($_SERVER["REQUEST_METHOD"] === "POST") {

    $role = trim($_POST["role"] ?? "");
    $email = strtolower(trim($_POST["email"] ?? ""));
    $password = $_POST["password"] ?? "";

    if ($role === "" || $email === "" || $password === "") {

        $error = "Please complete all fields.";

    } else {

        $stmt = $conn->prepare(
            "SELECT user_id, fullname, username, email,
                    password, role, status
             FROM users
             WHERE email = ? AND role = ?
             LIMIT 1"
        );

        $stmt->bind_param("ss", $email, $role);
        $stmt->execute();

        $result = $stmt->get_result();

        if ($result->num_rows === 1) {

            $account = $result->fetch_assoc();

            if (
                $account["status"] === "Active" &&
                password_verify($password, $account["password"])
            ) {

                // Create secure session
                session_regenerate_id(true);

                $_SESSION["user_id"] = $account["user_id"];
                $_SESSION["fullname"] = $account["fullname"];
                $_SESSION["username"] = $account["username"];
                $_SESSION["email"] = $account["email"];
                $_SESSION["role"] = $account["role"];

                // Redirect based on account role
                switch ($account["role"]) {

                   case "Patient":
    header("Location: pages/patient-dashboard.php");
    exit;

                    case "Clinic Staff":
                        header("Location: pages/staff-dashboard.html");
                        exit;

                    case "Doctor":
                        header("Location: pages/doctor-dashboard.php");
                        exit;

                    case "Administrator":
                        header("Location: pages/admin-dashboard.php");
                        exit;
                }

            } else {

                $error = "Invalid email or password, or account is inactive.";
            }

        } else {

            $error = "Invalid email, password, or selected role.";
        }

        $stmt->close();
    }
}
?>

<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>CareQueue | Login</title>

    <link rel="stylesheet" href="style.css">
</head>

<body>

    <main class="login-container">

        <div class="brand-section">

            <h1>CQAMS</h1>

            <p>
                Clinic Queue & Appointment Management System
            </p>

            <div class="brand-message">

                <h2>Your Health, Our Priority.</h2>

                <p>
                    Making clinic appointments and queue management easier.
                </p>

            </div>

        </div>


        <!-- RIGHT LOGIN SECTION -->
        <div class="form-section">

            <div class="form-header">

                <span class="welcome-label">WELCOME TO CAREQUEUE</span>

                <h2>Sign in to CareQueue</h2>

                <p>Please enter your account details.</p>

            </div>


            <form id="loginForm" method="POST" action="index.php">

                <?php if ($success !== ""): ?>
                    <p style="color: green; margin-bottom: 12px;">
                        <?php echo htmlspecialchars($success); ?>
                    </p>
                <?php endif; ?>


                <?php if ($error !== ""): ?>
                    <p style="color: red; margin-bottom: 12px;">
                        <?php echo htmlspecialchars($error); ?>
                    </p>
                <?php endif; ?>


                <label for="role">Account Type</label>

                <select id="role" name="role" required>

                    <option value="">Select your role</option>

                    <option value="Patient">Patient</option>

                    <option value="Clinic Staff">Clinic Staff</option>

                    <option value="Doctor">Doctor</option>

                    <option value="Administrator">Administrator</option>

                </select>


                <label for="email">Email Address</label>

                <input
                    type="email"
                    id="email"
                    name="email"
                    placeholder="Enter your email"
                    required
                >


                <label for="password">Password</label>

                <input
                    type="password"
                    id="password"
                    name="password"
                    placeholder="Enter your password"
                    required
                >


                <div class="form-options">

                    <label class="remember">

                        <input type="checkbox" id="remember">

                        Remember me

                    </label>

                    <a href="#" id="forgotPassword">
                        Forgot password?
                    </a>

                </div>


                <button type="submit" class="login-button">
                    Sign In
                </button>

            </form>


            <p class="register-text">

                Don't have an account?

                <a href="register.php" id="registerLink">
                    Create an account
                </a>

            </p>

        </section>

    </main>

    <!script src="script.js"></script>

</body>
</html>
