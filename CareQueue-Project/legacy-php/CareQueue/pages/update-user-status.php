<?php
session_start();

if (
    !isset($_SESSION['user_id']) ||
    $_SESSION['role'] !== 'Administrator'
) {
    header("Location: ../index.php");
    exit;
}

require_once '../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header("Location: admin-dashboard.php");
    exit;
}

// Verify CSRF token
if (
    !isset($_POST['csrf_token'], $_SESSION['csrf_token']) ||
    !hash_equals($_SESSION['csrf_token'], $_POST['csrf_token'])
) {
    die("Invalid request. Please refresh the page and try again.");
}

$userId = filter_input(INPUT_POST, 'user_id', FILTER_VALIDATE_INT);
$newStatus = $_POST['status'] ?? '';

if (!$userId || !in_array($newStatus, ['Active', 'Inactive'], true)) {
    die("Invalid user or status.");
}

// Prevent changing your own account
if ($userId === (int) $_SESSION['user_id']) {
    die("You cannot change your own account status.");
}

// Check target account
$check = $conn->prepare(
    "SELECT role FROM users WHERE user_id = ? LIMIT 1"
);
$check->bind_param("i", $userId);
$check->execute();

$result = $check->get_result();
$user = $result->fetch_assoc();

if (!$user) {
    die("User account not found.");
}

// Protect Administrator accounts
if ($user['role'] === 'Administrator') {
    die("Administrator accounts cannot be changed here.");
}

// Update account status
$update = $conn->prepare(
    "UPDATE users SET status = ? WHERE user_id = ?"
);
$update->bind_param("si", $newStatus, $userId);

if ($update->execute()) {
    header("Location: admin-dashboard.php?status=updated");
    exit;
}

die("Unable to update account status.");
?>