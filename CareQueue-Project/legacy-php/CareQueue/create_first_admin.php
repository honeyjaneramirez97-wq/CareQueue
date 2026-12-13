
<?php
require_once __DIR__ . '/config/database.php';

$message = "";
$adminExists = false;

// Check if an Administrator account already exists
$checkAdmin = $conn->prepare(
    "SELECT user_id FROM users WHERE role = 'Administrator' LIMIT 1"
);
$checkAdmin->execute();
$result = $checkAdmin->get_result();

if ($result->num_rows > 0) {
    $adminExists = true;
}

$checkAdmin->close();

if ($_SERVER["REQUEST_METHOD"] === "POST" && !$adminExists) {

    $fullname = trim($_POST["fullname"] ?? "");
    $username = trim($_POST["username"] ?? "");
    $email = strtolower(trim($_POST["email"] ?? ""));
    $password = $_POST["password"] ?? "";

    if ($fullname === "" || $username === "" ||
        $email === "" || $password === "") {

        $message = "Please complete all fields.";

    } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {

        $message = "Please enter a valid email address.";

    } elseif (strlen($password) < 8) {

        $message = "Password must be at least 8 characters.";

    } else {

        // Check existing username or email
        $check = $conn->prepare(
            "SELECT user_id FROM users
             WHERE username = ? OR email = ?"
        );

        $check->bind_param("ss", $username, $email);
        $check->execute();

        $existing = $check->get_result();

        if ($existing->num_rows > 0) {

            $message = "Username or email is already in use.";

        } else {

            $hashedPassword = password_hash(
                $password,
                PASSWORD_DEFAULT
            );

            $role = "Administrator";
            $status = "Active";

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

            if ($stmt->execute()) {
                $message = "Administrator account created successfully!";
                $adminExists = true;
            }

            $stmt->close();
        }

        $check->close();
    }
}
?>

<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Create First Administrator | CareQueue</title>
</head>
<body>

    <h2>CareQueue - First Administrator Setup</h2>

    <?php if ($message !== ""): ?>
        <p><?php echo htmlspecialchars($message); ?></p>
    <?php endif; ?>

    <?php if ($adminExists): ?>

        <p>An Administrator account already exists.</p>
        <a href="index.php">Go to Login</a>

    <?php else: ?>

        <form method="POST" action="create_first_admin.php">

            <label>Full Name</label><br>
            <input type="text" name="fullname" required><br><br>

            <label>Username</label><br>
            <input type="text" name="username" required><br><br>

            <label>Email Address</label><br>
            <input type="email" name="email" required><br><br>

            <label>Password (minimum 8 characters)</label><br>
            <input type="password" name="password" minlength="8" required><br><br>

            <button type="submit">Create Administrator Account</button>

        </form>

    <?php endif; ?>

</body>
</html>
