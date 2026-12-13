
<?php
session_start();

// Check if user is logged in
if (!isset($_SESSION['user_id'])) {
    header("Location: ../index.php");
    exit;
}

// Allow Doctor only
if ($_SESSION['role'] !== 'Doctor') {
    header("Location: ../index.php");
    exit;
}

// Connect to database
require_once '../config/database.php';

// Get logged-in Doctor information
$doctorName = $_SESSION['fullname'];
$doctorEmail = $_SESSION['email'];
$doctorId = $_SESSION['user_id'];
// Get current Doctor information from database
$stmt = $conn->prepare(
    "SELECT fullname, username, email, role, status
     FROM users
     WHERE user_id = ?
     LIMIT 1"
);

$stmt->bind_param("i", $doctorId);
$stmt->execute();

$doctor = $stmt->get_result()->fetch_assoc();

if (!$doctor || $doctor['status'] !== 'Active') {
    $_SESSION = [];
    session_destroy();
    header("Location: ../index.php");
    exit;
}
?>



<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Doctor Dashboard | CareQueue</title>
    <link rel="stylesheet" href="dashboard.css">
    <link rel="stylesheet" href="doctor-dashboard.css">
</head>
<body>

<div class="app-layout">

    <aside class="sidebar" id="sidebar">
        <div class="brand">
            <div class="brand-logo">+</div>
            <div>
                <h2>CareQueue</h2>
                <span>DOCTOR PORTAL</span>
            </div>
        </div>

        <nav class="navigation">
            <p class="nav-label">MENU</p>
            <a href="#overview" class="nav-link active">▦ Dashboard</a>
            <a href="#patients" class="nav-link">♙ Assigned Patients</a>
            <a href="#consultations" class="nav-link">▣ Consultations</a>
            <a href="#profile" class="nav-link">♙ My Profile</a>
        </nav>

        <div class="sidebar-bottom">
            <button class="logout-button" id="logoutButton">↪ Sign Out</button>
        </div>
    </aside>

    <main class="main-content">
        <header class="topbar">
            <button class="menu-button" id="menuButton">☰</button>

            <div class="page-heading">
                <h2>Doctor Dashboard</h2>
                <p>Manage your assigned patients and consultations.</p>
            </div>

            <a href="#profile" class="user-info">
                <div class="user-avatar" id="userAvatar">D</div>
                <div>
                    <strong id="displayUserName">Doctor</strong>
                    <span id="displayUserRole">Doctor Account</span>
                </div>
            </a>
        </header>

        <div class="content-wrapper">

            <section class="welcome-card" id="overview">
                <div>
                    <span>DOCTOR MANAGEMENT PORTAL</span>
                    <h1 id="welcomeName">Welcome, Doctor!</h1>
                    <p>Review your assigned patients and manage their consultation status.</p>
                </div>
            </section>

            <section class="stats-grid">
                <div class="stat-card">
                    <div class="stat-icon">♙</div>
                    <p>Assigned Patients</p>
                    <h2 id="totalPatients">4</h2>
                    <span>Sample records</span>
                </div>

                <div class="stat-card">
                    <div class="stat-icon">◷</div>
                    <p>Waiting Patients</p>
                    <h2 id="waitingCount">2</h2>
                    <span>Sample records</span>
                </div>

                <div class="stat-card">
                    <div class="stat-icon">✓</div>
                    <p>Completed Consultations</p>
                    <h2 id="completedCount">1</h2>
                    <span>Sample records</span>
                </div>
            </section>

            <section class="panel" id="patients">
                <div class="panel-header">
                    <div>
                        <h3>Assigned Patients</h3>
                        <p>View patients assigned to you.</p>
                    </div>
                </div>

                <div class="doctor-table-wrapper">
                    <table class="doctor-table">
                        <thead>
                            <tr>
                                <th>Patient Name</th>
                                <th>Queue No.</th>
                                <th>Service</th>
                                <th>Status</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody id="patientTable">
                            <tr>
                                <td>Juan Dela Cruz</td>
                                <td>A-024</td>
                                <td>General Consultation</td>
                                <td><span class="status serving">Serving</span></td>
                                <td><button class="view-button">View</button></td>
                            </tr>
                            <tr>
                                <td>Maria Santos</td>
                                <td>A-025</td>
                                <td>Medical Checkup</td>
                                <td><span class="status waiting">Waiting</span></td>
                                <td><button class="view-button">View</button></td>
                            </tr>
                            <tr>
                                <td>Pedro Reyes</td>
                                <td>A-026</td>
                                <td>Follow-up Consultation</td>
                                <td><span class="status waiting">Waiting</span></td>
                                <td><button class="view-button">View</button></td>
                            </tr>
                            <tr>
                                <td>Ana Garcia</td>
                                <td>A-027</td>
                                <td>General Consultation</td>
                                <td><span class="status completed">Completed</span></td>
                                <td><button class="view-button">View</button></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <section class="panel" id="consultations">
                <div class="panel-header">
                    <div>
                        <h3>Consultation Management</h3>
                        <p>Select an assigned patient to update their consultation.</p>
                    </div>
                </div>

                <form id="consultationForm" class="consultation-form">
                    <div class="form-group">
                        <label for="consultationPatient">Select Patient</label>
                        <select id="consultationPatient" required>
                            <option value="">Choose a patient</option>
                            <option value="Juan Dela Cruz">Juan Dela Cruz - A-024</option>
                            <option value="Maria Santos">Maria Santos - A-025</option>
                            <option value="Pedro Reyes">Pedro Reyes - A-026</option>
                            <option value="Ana Garcia">Ana Garcia - A-027</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label for="consultationStatus">Consultation Status</label>
                        <select id="consultationStatus" required>
                            <option value="">Select status</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed">Completed</option>
                        </select>
                    </div>

                    <button type="submit" class="primary-button">
                        Update Consultation
                    </button>
                </form>
            </section>

            <!-- MY PROFILE -->
            <section class="panel" id="profile">
                <div class="panel-header">
                    <div>
                        <h3>My Profile</h3>
                        <p>View and manage your account information.</p>
                    </div>
                    <button type="button" class="primary-button" id="editProfileBtn">
                        Edit Profile
                    </button>
                </div>

                <div class="profile-card">
                    <div class="profile-avatar" id="profileAvatar">D</div>
                    <div>
                        <h2 id="profileDisplayName">Doctor</h2>
                        <span id="profileDisplayRole">DOCTOR ACCOUNT</span>
                    </div>
                </div>

                <form id="profileForm">
                    <div class="profile-details">

                        <div class="form-group">
                            <label for="profileFullName">Full Name</label>
                            <input type="text" id="profileFullName" required disabled>
                        </div>

                        <div class="form-group">
                            <label for="profileUsername">Username</label>
                            <input type="text" id="profileUsername" required disabled>
                        </div>

                        <div class="form-group">
                            <label for="profileEmail">Email Address</label>
                            <input type="email" id="profileEmail" required disabled>
                        </div>

                        <div class="form-group">
                            <label for="profilePassword">New Password</label>
                            <input type="password" id="profilePassword"
                                   placeholder="Leave blank to keep current password"
                                   disabled>
                        </div>

                        <div class="form-group">
                            <label>Account Role</label>
                            <input type="text" id="profileRole" value="Doctor" disabled>
                        </div>

                        <div class="form-group">
                            <label>Account Status</label>
                            <input type="text" id="profileStatus" value="Active" disabled>
                        </div>

                    </div>

                    <div class="profile-actions" id="profileActions" style="display:none;">
                        <button type="submit" class="primary-button">
                            Save Changes
                        </button>
                        <button type="button" class="cancel-button" id="cancelProfileBtn">
                            Cancel
                        </button>
                    </div>
                </form>
            </section>

            <footer>
                © 2026 CareQueue. All rights reserved.
            </footer>

        </div>
    </main>
</div>

<script src="doctor-dashboard.js"></script>
</body>
</html>
