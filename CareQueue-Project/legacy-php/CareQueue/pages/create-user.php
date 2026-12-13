
<?php
session_start();

if (!isset($_SESSION['user_id']) || $_SESSION['role'] !== 'Administrator') {
    header("Location: ../index.php");
    exit;
}

require_once '../config/database.php';

if ($_SERVER["REQUEST_METHOD"] === "POST") {

    $fullname = trim($_POST['fullname'] ?? '');
    $username = trim($_POST['username'] ?? '');
    $email = trim($_POST['email'] ?? '');
    $password = $_POST['password'] ?? '';
    $role = $_POST['role'] ?? '';

    // Only allow Doctor and Clinic Staff
    if (!in_array($role, ['Doctor', 'Clinic Staff'], true)) {
        die("Invalid account role.");
    }

    if (
        $fullname === '' ||
        $username === '' ||
        $email === '' ||
        $password === ''
    ) {
        die("Please complete all fields.");
    }

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        die("Invalid email address.");
    }

  $confirmPassword = $_POST['confirm_password'] ?? '';

if (strlen($password) < 6) {
    die("Password must be at least 6 characters.");
}

if ($password !== $confirmPassword) {
    die("Passwords do not match.");
}
    // Check duplicate username or email
    $check = $conn->prepare(
        "SELECT user_id FROM users WHERE username = ? OR email = ?"
    );

    $check->bind_param("ss", $username, $email);
    $check->execute();
    $result = $check->get_result();

    if ($result->num_rows > 0) {
        die("Username or email already exists.");
    }

    $hashedPassword = password_hash($password, PASSWORD_DEFAULT);

    $stmt = $conn->prepare(
        "INSERT INTO users (fullname, username, email, password, role, status)
         VALUES (?, ?, ?, ?, ?, 'Active')"
    );

    $stmt->bind_param(
        "sssss",
        $fullname,
        $username,
        $email,
        $hashedPassword,
        $role
    );

    if ($stmt->execute()) {
        header("Location: admin-dashboard.php?created=success");
        exit;
    } else {
        echo "Error creating account: " . htmlspecialchars($stmt->error);
    }
}
?>
