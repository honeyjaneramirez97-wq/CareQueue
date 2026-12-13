
<?php
session_start();

error_reporting(E_ALL);
ini_set('display_errors', 1);

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

require_once __DIR__ . '/config/database.php';

// --------------------------------------------------
// INITIALIZE VARIABLES
// --------------------------------------------------

$message = "";
$messageType = "";

$fullname = "";
$username = "";
$email = "";

// --------------------------------------------------
// CREATE CSRF TOKEN
// --------------------------------------------------

if (empty($_SESSION['csrf_token'])) {
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}

// --------------------------------------------------
// PROCESS REGISTRATION
// --------------------------------------------------

if ($_SERVER["REQUEST_METHOD"] === "POST") {

    // Preserve submitted values for the form
    $fullname = trim($_POST["fullname"] ?? "");
    $username = trim($_POST["username"] ?? "");
    $email = strtolower(trim($_POST["email"] ?? ""));

    $password = $_POST["password"] ?? "";
    $confirmPassword = $_POST["confirmPassword"] ?? "";

    $csrfToken = $_POST["csrf_token"] ?? "";

    // ----------------------------------------------
    // CSRF VALIDATION
    // ----------------------------------------------

    if (
        !is_string($csrfToken) ||
        !hash_equals($_SESSION['csrf_token'], $csrfToken)
    ) {
        $message = "Invalid form submission. Please refresh the page.";
        $messageType = "error";

    // ----------------------------------------------
    // REQUIRED FIELD VALIDATION
    // ----------------------------------------------

    } elseif (
        $fullname === "" ||
        $username === "" ||
        $email === "" ||
        $password === "" ||
        $confirmPassword === ""
    ) {
        $message = "Please complete all required fields.";
        $messageType = "error";

    // ----------------------------------------------
    // FULL NAME VALIDATION
    // ----------------------------------------------

    } elseif (strlen($fullname) > 100) {
        $message = "Full name must not exceed 100 characters.";
        $messageType = "error";

    // ----------------------------------------------
    // USERNAME VALIDATION
    // ----------------------------------------------

    } elseif (strlen($username) < 3 || strlen($username) > 50) {
        $message = "Username must be 3 to 50 characters long.";
        $messageType = "error";

    } elseif (!preg_match('/^[a-zA-Z0-9._-]+$/', $username)) {
        $message = "Username may contain letters, numbers, dots, underscores, and hyphens only.";
        $messageType = "error";

    // ----------------------------------------------
    // EMAIL VALIDATION
    // ----------------------------------------------

    } elseif (
        strlen($email) > 100 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL)
    ) {
        $message = "Please enter a valid email address.";
        $messageType = "error";

    // ----------------------------------------------
    // PASSWORD VALIDATION
    // ----------------------------------------------

    } elseif (strlen($password) < 6) {
        $message = "Password must be at least 6 characters.";
        $messageType = "error";

    } elseif ($password !== $confirmPassword) {
        $message = "Passwords do not match.";
        $messageType = "error";

    } else {

        try {

            // ------------------------------------------
            // CHECK DUPLICATE USERNAME OR EMAIL
            // ------------------------------------------

            $check = $conn->prepare(
                "SELECT user_id
                 FROM users
                 WHERE username = ? OR email = ?
                 LIMIT 1"
            );

            $check->bind_param("ss", $username, $email);
            $check->execute();

            $result = $check->get_result();

            if ($result->num_rows > 0) {

                $message = "Username or email is already registered.";
                $messageType = "error";

                $check->close();

            } else {

                $check->close();

                // --------------------------------------
                // HASH PASSWORD
                // --------------------------------------

                $hashedPassword = password_hash(
                    $password,
                    PASSWORD_DEFAULT
                );

                // --------------------------------------
                // SET DEFAULT ACCOUNT DETAILS
                // --------------------------------------

                $role = "Patient";
                $status = "Active";

                // --------------------------------------
                // INSERT PATIENT ACCOUNT
                // --------------------------------------

                $stmt = $conn->prepare(
                    "INSERT INTO users
                    (fullname, username, email, password, role, status)
                    VALUES (?, ?, ?, ?, ?, ?)"
                );

                $stmt->bind_param(
                    "ssssss",
                    $fullname,
                    $username,
                    $email,
                    $hashedPassword,
                    $role,
                    $status
                );

                $stmt->execute();
                $stmt->close();

                // Regenerate CSRF token after successful registration
                $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

                // Redirect to login page
                header("Location: index.php?registered=1");
                exit;
            }

        } catch (mysqli_sql_exception $e) {

            // Log the actual error for development
            error_log("CareQueue Registration Error: " . $e->getMessage());

            // Show a safe message to the user
            $message = "Registration could not be completed. Please try again.";
            $messageType = "error";
        }
    }
}
?>

<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">

    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>Patient Registration | CareQueue</title>

    <link rel="stylesheet" href="register.css">
</head>

<body>

    <div class="register-container">

        <div class="register-card">

            <!-- CAREQUEUE BRANDING -->
            <div class="logo">

                <h1>Care<span>Queue</span></h1>

                <p>
                    Clinic Queue & Appointment Management System
                </p>

            </div>


            <!-- FORM HEADING -->
            <div class="form-heading">

                <h2>Create Patient Account</h2>

                <p>Fill in the information below to register.</p>

            </div>


            <!-- MESSAGE -->
            <?php if ($message !== ""): ?>

                <p class="<?php echo htmlspecialchars($messageType); ?>-message">
                    <?php echo htmlspecialchars($message, ENT_QUOTES, 'UTF-8'); ?>
                </p>

            <?php endif; ?>


            <!-- REGISTRATION FORM -->
            <form method="POST" action="register.php">

                <!-- CSRF TOKEN -->
                <input
                    type="hidden"
                    name="csrf_token"
                    value="<?php echo htmlspecialchars($_SESSION['csrf_token'], ENT_QUOTES, 'UTF-8'); ?>"
                >


                <!-- FULL NAME -->
                <div class="form-group">

                    <label for="fullname">Full Name</label>

                    <input
                        type="text"
                        id="fullname"
                        name="fullname"
                        placeholder="Enter your full name"
                        value="<?php echo htmlspecialchars($fullname, ENT_QUOTES, 'UTF-8'); ?>"
                        maxlength="100"
                        autocomplete="name"
                        required
                    >

                </div>


                <!-- USERNAME -->
                <div class="form-group">

                    <label for="username">Username</label>

                    <input
                        type="text"
                        id="username"
                        name="username"
                        placeholder="Create a username"
                        value="<?php echo htmlspecialchars($username, ENT_QUOTES, 'UTF-8'); ?>"
                        minlength="3"
                        maxlength="50"
                        pattern="[a-zA-Z0-9._-]+"
                        title="Use letters, numbers, dots, underscores, or hyphens."
                        autocomplete="off"
                        required
                    >

                </div>


                <!-- EMAIL -->
                <div class="form-group">

                    <label for="email">Email Address</label>

                    <input
                        type="email"
                        id="email"
                        name="email"
                        placeholder="Enter your email"
                        value="<?php echo htmlspecialchars($email, ENT_QUOTES, 'UTF-8'); ?>"
                        maxlength="100"
                        autocomplete="email"
                        required
                    >

                </div>


                <!-- PASSWORD -->
                <div class="form-group">

                    <label for="password">Password</label>

                    <input
                        type="password"
                        id="password"
                        name="password"
                        placeholder="Create a password"
                        minlength="6"
                        autocomplete="new-password"
                        required
                    >

                </div>


                <!-- CONFIRM PASSWORD -->
                <div class="form-group">

                    <label for="confirmPassword">Confirm Password</label>

                    <input
                        type="password"
                        id="confirmPassword"
                        name="confirmPassword"
                        placeholder="Confirm your password"
                        minlength="6"
                        autocomplete="new-password"
                        required
                    >

                </div>


                <!-- SUBMIT BUTTON -->
                <button type="submit" class="register-btn">
                    Create Account
                </button>

            </form>


            <!-- LOGIN LINK -->
            <p class="login-link">

                Already have an account?

                <a href="index.php">Login here</a>

            </p>


            <!-- ROLE NOTICE -->
            <p class="role-notice">

                Note: This registration is for patients only.

            </p>

        </div>

    </div>

</body>

</html>
