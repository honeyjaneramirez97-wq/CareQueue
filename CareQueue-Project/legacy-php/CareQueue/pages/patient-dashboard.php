<?php
session_start();

if (!isset($_SESSION['user_id'])) {
    header("Location: ../index.php");
    exit;
}

if ($_SESSION['role'] !== 'Patient') {
    header("Location: ../index.php");
    exit;
}

$fullname = $_SESSION['fullname'];
$email = $_SESSION['email'];
$username = $_SESSION['username'];
?>


<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Patient Dashboard | CareQueue</title>
    <link rel="stylesheet" href="dashboard.css">
</head>
<body>

<div class="app-layout">

    <aside class="sidebar" id="sidebar">
        <div class="brand">
            <div class="brand-logo">+</div>
            <div>
                <h2>CareQueue</h2>
                <span>PATIENT PORTAL</span>
            </div>
        </div>

        <nav class="navigation">
            <p class="nav-label">MENU</p>

            <a href="#overview" class="nav-link active"><span>▦</span> Dashboard</a>
            <a href="#appointments" class="nav-link"><span>▣</span> My Appointments</a>
            <a href="#booking" class="nav-link"><span>＋</span> Book Appointment</a>
            <a href="#queue" class="nav-link"><span>◷</span> Queue Status</a>
            <a href="#services" class="nav-link"><span>✚</span> Clinic Services</a>
            <a href="#profile" class="nav-link"><span>♙</span> My Profile</a>
        </nav>

        <div class="sidebar-bottom">
            <button class="logout-button" id="logoutButton">↪ Sign Out</button>
        </div>
    </aside>

    <main class="main-content">

        <header class="topbar">
            <button class="menu-button" id="menuButton">☰</button>

            <div class="page-heading">
                <h2>Patient Dashboard</h2>
                <p>Welcome to your CareQueue account.</p>
            </div>

            <a href="#profile" class="user-info">
                <div class="user-avatar" id="userAvatar">P</div>
                <div>
                    <strong id="displayUserName">
    <?php echo htmlspecialchars($fullname); ?>
</strong>
                    <span id="displayUserRole">Patient</span>
                </div>
            </a>
        </header>

        <div class="content-wrapper">

            <section class="welcome-card" id="overview">
                <div>
                    <span>WELCOME TO CAREQUEUE</span>
                    <h1 id="welcomeName">
    Hello, <?php echo htmlspecialchars($fullname); ?>! 👋
</h1>
                    <p>Manage your appointments and monitor your clinic queue in one convenient place.</p>
                </div>
                <a href="#booking" class="primary-button">+ Book Appointment</a>
            </section>

            <section class="stats-grid">
                <div class="stat-card">
                    <div class="stat-icon">▣</div>
                    <p>Total Appointments</p>
                    <h2>02</h2>
                    <span>Sample information</span>
                </div>

                <div class="stat-card">
                    <div class="stat-icon">◷</div>
                    <p>Upcoming Appointments</p>
                    <h2>01</h2>
                    <span>Sample information</span>
                </div>

                <div class="stat-card">
                    <div class="stat-icon">✓</div>
                    <p>Completed</p>
                    <h2>01</h2>
                    <span>Sample information</span>
                </div>
            </section>

            <section class="content-grid">

                <div class="panel" id="appointments">
                    <div class="panel-header">
                        <div>
                            <h3>Recent Appointments</h3>
                            <p>Your latest appointment records</p>
                        </div>
                        <a href="#appointments">View all</a>
                    </div>

                    <div class="appointment-item">
                        <div class="appointment-date">
                            <strong>18</strong>
                            <span>NOV</span>
                        </div>
                        <div class="appointment-details">
                            <strong>General Consultation</strong>
                            <span>9:30 AM · Main Clinic</span>
                        </div>
                        <span class="status confirmed">Confirmed</span>
                    </div>

                    <div class="appointment-item">
                        <div class="appointment-date">
                            <strong>05</strong>
                            <span>NOV</span>
                        </div>
                        <div class="appointment-details">
                            <strong>Medical Checkup</strong>
                            <span>10:00 AM · Main Clinic</span>
                        </div>
                        <span class="status completed">Completed</span>
                    </div>
                </div>

                <div class="panel" id="queue">
                    <div class="panel-header">
                        <div>
                            <h3>Queue Status</h3>
                            <p>Your current queue information</p>
                        </div>
                    </div>

                    <div class="queue-box">
                        <span>YOUR QUEUE NUMBER</span>
                        <h1>A-025</h1>
                        <p>General Consultation</p>
                    </div>

                    <div class="queue-info">
                        <div>
                            <span>Patients Ahead</span>
                            <strong>05</strong>
                        </div>
                        <div>
                            <span>Queue Status</span>
                            <strong class="waiting">Waiting</strong>
                        </div>
                    </div>
                </div>

            </section>

            <section class="panel booking-panel" id="booking">
                <div class="panel-header">
                    <div>
                        <h3>Book an Appointment</h3>
                        <p>Choose a service and preferred schedule.</p>
                    </div>
                </div>

                <form id="bookingForm" class="booking-form">
                    <div class="form-group">
                        <label for="service">Clinic Service</label>
                        <select id="service" required>
                            <option value="">Select a service</option>
                            <option>General Consultation</option>
                            <option>Medical Checkup</option>
                            <option>Follow-up Consultation</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label for="appointmentDate">Preferred Date</label>
                        <input type="date" id="appointmentDate" required>
                    </div>

                    <div class="form-group">
                        <label for="appointmentTime">Preferred Time</label>
                        <select id="appointmentTime" required>
                            <option value="">Select a time</option>
                            <option>8:00 AM</option>
                            <option>9:00 AM</option>
                            <option>10:00 AM</option>
                            <option>1:00 PM</option>
                            <option>2:00 PM</option>
                        </select>
                    </div>

                    <button type="submit" class="primary-button">
                        Submit Appointment Request
                    </button>
                </form>
            </section>

            <section class="panel" id="services">
                <div class="panel-header">
                    <div>
                        <h3>Clinic Services</h3>
                        <p>Available services (sample information)</p>
                    </div>
                </div>

                <div class="services-grid">
                    <div class="service-card">
                        <div>✚</div>
                        <strong>General Consultation</strong>
                        <p>Basic medical consultation.</p>
                    </div>

                    <div class="service-card">
                        <div>♡</div>
                        <strong>Medical Checkup</strong>
                        <p>General health assessment.</p>
                    </div>

                    <div class="service-card">
                        <div>↻</div>
                        <strong>Follow-up</strong>
                        <p>Follow-up medical consultation.</p>
                    </div>
                </div>
            </section>

            <!-- USER PROFILE -->
            <section class="panel profile-panel" id="profile">

                <div class="panel-header">
                    <div>
                        <h3>My Profile</h3>
                        <p>Manage your personal account information</p>
                    </div>

                    <button
                        type="button"
                        class="primary-button"
                        id="editProfileBtn">
                        Edit Profile
                    </button>
                </div>

                <div class="profile-card">
                    <div class="profile-avatar" id="profileAvatar">P</div>
                    <div>
                        <h2 id="profileDisplayName">Loading...</h2>
                        <span id="profileDisplayRole">Patient</span>
                    </div>
                </div>

                <form id="profileForm">

                    <div class="profile-details">

                        <div class="form-group">
                            <label for="profileFullName">Full Name</label>
                            <input
                                type="text"
                                id="profileFullName"
                                disabled
                                required>
                        </div>

                        <div class="form-group">
                            <label for="profileEmail">Email Address</label>
                            <input
                                type="email"
                                id="profileEmail"
                                disabled
                                required>
                        </div>

                        <div class="form-group">
                            <label for="profileUsername">Username</label>
                            <input
                                type="text"
                                id="profileUsername"
                                disabled
                                required>
                        </div>

                        <div class="form-group">
                            <label for="profilePassword">New Password</label>
                            <input
                                type="password"
                                id="profilePassword"
                                placeholder="Leave blank to keep current password"
                                disabled>
                        </div>

                        <div>
                            <span>Account Type</span>
                            <strong id="profileRole">Patient</strong>
                        </div>

                        <div>
                            <span>Account Status</span>
                            <strong id="profileStatus">Active</strong>
                        </div>

                    </div>

                    <div class="profile-actions" id="profileActions" style="display: none;">

                        <button type="submit" class="primary-button">
                            Save Changes
                        </button>

                        <button
                            type="button"
                            class="cancel-button"
                            id="cancelProfileBtn">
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

<script src="dashboard.js"></script>
</body>
</html>
