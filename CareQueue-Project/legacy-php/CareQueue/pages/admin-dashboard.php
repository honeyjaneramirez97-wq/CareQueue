
<?php
session_start();

// Check if user is logged in
if (!isset($_SESSION['user_id'])) {
    header("Location: ../index.php");
    exit;
}

// Allow Administrator only
if ($_SESSION['role'] !== 'Administrator') {
    header("Location: ../index.php");
    exit;
}

// Connect to database
require_once '../config/database.php';

// Get administrator information
$adminName = $_SESSION['fullname'];
$adminEmail = $_SESSION['email'];

// Generate security token
if (empty($_SESSION['csrf_token'])) {
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}

// Get total registered users
$userCountResult = $conn->query("SELECT COUNT(*) AS total FROM users");
$userCount = $userCountResult->fetch_assoc()['total'];

// Get all registered users
$usersResult = $conn->query(
    "SELECT user_id, fullname, username, email, role, status
     FROM users
     ORDER BY created_at DESC"
);
?>



<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Administrator Dashboard | CareQueue</title>
    <link rel="stylesheet" href="dashboard.css">
    <link rel="stylesheet" href="admin-dashboard.css">
</head>
<body>

<div class="app-layout">

    <aside class="sidebar" id="sidebar">
        <div class="brand">
            <div class="brand-logo">+</div>
            <div>
                <h2>CareQueue</h2>
                <span>ADMIN PORTAL</span>
            </div>
        </div>

        <nav class="navigation">
            <p class="nav-label">MENU</p>
            <a href="#overview" class="nav-link active">▦ Dashboard</a>
            <a href="#users" class="nav-link">♙ User Management</a>
            <a href="#services" class="nav-link">▣ Clinic Services</a>
            <a href="#schedules" class="nav-link">◷ Schedules</a>
            <a href="#reports" class="nav-link">▤ Reports</a>
        </nav>

        <div class="sidebar-bottom">
            <a href="../logout.php" class="logout-button">
    ↪ Sign Out
</a>
        </div>
    </aside>

    <main class="main-content">

        <header class="topbar">
            <button class="menu-button" id="menuButton">☰</button>

            <div class="page-heading">
                <h2>Administrator Dashboard</h2>
                <p>Manage users, services, schedules, and clinic records.</p>
            </div>

            <div class="user-info">
                <div class="user-avatar">A</div>
                <div>
                    <strong><?php echo htmlspecialchars($adminName); ?></strong>
<span>Administrator Account</span>
                </div>
            </div>
        </header>

        <div class="content-wrapper">

            <!-- OVERVIEW -->
            <section class="welcome-card" id="overview">
                <div>
                    <span>ADMINISTRATION PORTAL</span>
                    <h1>Welcome, <?php echo htmlspecialchars($adminName); ?>!</h1>
                    <p>Manage the CareQueue system and monitor clinic operations.</p>
                </div>
            </section>

            <!-- STATISTICS -->
            <section class="stats-grid">
                <div class="stat-card">
                    <div class="stat-icon">♙</div>
                    <p>Total Users</p>
                    <h2 id="totalUsers">
    <?php echo $userCount; ?>
</h2>
                    <span>Sample records</span>
                </div>

                <div class="stat-card">
                    <div class="stat-icon">▣</div>
                    <p>Clinic Services</p>
                    <h2 id="totalServices">3</h2>
                    <span>Sample records</span>
                </div>

                <div class="stat-card">
                    <div class="stat-icon">◷</div>
                    <p>Appointments</p>
                    <h2 id="totalAppointments">12</h2>
                    <span>Sample records</span>
                </div>
            </section>

            <!-- USER MANAGEMENT -->
            <section class="panel" id="users">
                <div class="panel-header">
                    <div>
                        <h3>User Management</h3>
                        <p>View and manage system users.</p>
                    </div>
                </div>

                <div class="admin-table-wrapper">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Email</th>
                                <th>Role</th>
                                <th>Status</th>
                                <th>Action</th>
                            </tr>
                        </thead>

                        
<tbody id="userTable">
    <?php while ($user = $usersResult->fetch_assoc()): ?>
        <tr>
            <td>
                <?php echo htmlspecialchars($user['fullname']); ?>
            </td>

            <td>
                <?php echo htmlspecialchars($user['email']); ?>
            </td>

            <td>
                <?php echo htmlspecialchars($user['role']); ?>
            </td>

            <td>
                <span class="admin-status <?php echo $user['status'] === 'Active' ? 'active-status' : ''; ?>">
                    <?php echo htmlspecialchars($user['status']); ?>
                </span>
            </td>

            <td>
    <?php if ($user['role'] !== 'Administrator' &&
              (int)$user['user_id'] !== (int)$_SESSION['user_id']): ?>

        <form method="POST" action="update-user-status.php">

            <input
                type="hidden"
                name="csrf_token"
                value="<?php echo htmlspecialchars($_SESSION['csrf_token']); ?>"
            >

            <input
                type="hidden"
                name="user_id"
                value="<?php echo (int)$user['user_id']; ?>"
            >

            <?php if ($user['status'] === 'Active'): ?>

                <input type="hidden" name="status" value="Inactive">

                <button type="submit" class="admin-action">
                    Deactivate
                </button>

            <?php else: ?>

                <input type="hidden" name="status" value="Active">

                <button type="submit" class="admin-action">
                    Activate
                </button>

            <?php endif; ?>

        </form>

    <?php else: ?>

        <span class="admin-muted">Protected Account</span>

    <?php endif; ?>
</td>
        </tr>
    <?php endwhile; ?>
</tbody>

                    </table>
                </div>

                <div class="admin-form-section">
                    <h4>Add New User</h4>

                    
<form id="userForm" class="admin-form" method="POST" action="create-user.php">

    <div class="form-group">
        <label for="newUserName">Full Name</label>
        <input
            type="text"
            id="newUserName"
            name="fullname"
            placeholder="Enter full name"
            required
        >
    </div>

    <div class="form-group">
        <label for="newUsername">Username</label>
        <input
            type="text"
            id="newUsername"
            name="username"
            placeholder="Create username"
            required
        >
    </div>

    <div class="form-group">
        <label for="newUserEmail">Email Address</label>
        <input
            type="email"
            id="newUserEmail"
            name="email"
            placeholder="Enter email"
            required
        >
    </div>

    <div class="form-group">
        <label for="newUserRole">User Role</label>
        <select id="newUserRole" name="role" required>
            <option value="">Select role</option>
            <option value="Doctor">Doctor</option>
            <option value="Clinic Staff">Clinic Staff</option>
        </select>
    </div>

    <div class="form-group">
        <label for="newUserPassword">Temporary Password</label>
        <input
            type="password"
            id="newUserPassword"
            name="password"
            placeholder="Create temporary password"
            minlength="6"
            required
        >
    </div>

    <div class="form-group">
        <label for="confirmUserPassword">Confirm Password</label>
        <input
            type="password"
            id="confirmUserPassword"
            name="confirm_password"
            placeholder="Confirm password"
            minlength="6"
            required
        >
    </div>

    <button type="submit" class="primary-button">
        + Create Account
    </button>

</form>

            <!-- CLINIC SERVICES -->
            <section class="panel" id="services">
                <div class="panel-header">
                    <div>
                        <h3>Clinic Services</h3>
                        <p>Manage the services offered by the clinic.</p>
                    </div>
                </div>

                <div class="admin-table-wrapper">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th>Service Name</th>
                                <th>Description</th>
                                <th>Status</th>
                                <th>Action</th>
                            </tr>
                        </thead>

                        <tbody id="serviceTable">
                            <tr>
                                <td>General Consultation</td>
                                <td>General health consultation</td>
                                <td><span class="admin-status active-status">Available</span></td>
                                <td><button class="admin-action">Disable</button></td>
                            </tr>
                            <tr>
                                <td>Medical Checkup</td>
                                <td>Basic medical examination</td>
                                <td><span class="admin-status active-status">Available</span></td>
                                <td><button class="admin-action">Disable</button></td>
                            </tr>
                            <tr>
                                <td>Follow-up Consultation</td>
                                <td>Follow-up patient consultation</td>
                                <td><span class="admin-status active-status">Available</span></td>
                                <td><button class="admin-action">Disable</button></td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div class="admin-form-section">
                    <h4>Add Clinic Service</h4>

                    <form id="serviceForm" class="admin-form">
                        <div class="form-group">
                            <label for="serviceName">Service Name</label>
                            <input type="text" id="serviceName" placeholder="Enter service name" required>
                        </div>

                        <div class="form-group">
                            <label for="serviceDescription">Description</label>
                            <input type="text" id="serviceDescription" placeholder="Enter description" required>
                        </div>

                        <button type="submit" class="primary-button">+ Add Service</button>
                    </form>
                </div>
            </section>

            <!-- SCHEDULES -->
            <section class="panel" id="schedules">
                <div class="panel-header">
                    <div>
                        <h3>Clinic Schedules</h3>
                        <p>Manage clinic operating schedules.</p>
                    </div>
                </div>

                <form id="scheduleForm" class="admin-form">
                    <div class="form-group">
                        <label for="scheduleDay">Day</label>
                        <select id="scheduleDay" required>
                            <option value="">Select day</option>
                            <option>Monday</option>
                            <option>Tuesday</option>
                            <option>Wednesday</option>
                            <option>Thursday</option>
                            <option>Friday</option>
                            <option>Saturday</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label for="openingTime">Opening Time</label>
                        <input type="time" id="openingTime" required>
                    </div>

                    <div class="form-group">
                        <label for="closingTime">Closing Time</label>
                        <input type="time" id="closingTime" required>
                    </div>

                    <button type="submit" class="primary-button">Add Schedule</button>
                </form>

                <div class="admin-table-wrapper schedule-table-space">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th>Day</th>
                                <th>Opening Time</th>
                                <th>Closing Time</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody id="scheduleTable">
                            <tr>
                                <td>Monday</td>
                                <td>08:00 AM</td>
                                <td>05:00 PM</td>
                                <td><button class="admin-action">Remove</button></td>
                            </tr>
                            <tr>
                                <td>Tuesday</td>
                                <td>08:00 AM</td>
                                <td>05:00 PM</td>
                                <td><button class="admin-action">Remove</button></td>
                            </tr>
                            <tr>
                                <td>Wednesday</td>
                                <td>08:00 AM</td>
                                <td>05:00 PM</td>
                                <td><button class="admin-action">Remove</button></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <!-- REPORTS -->
            <section class="panel" id="reports">
                <div class="panel-header">
                    <div>
                        <h3>Clinic Reports</h3>
                        <p>View a simple summary of clinic system records.</p>
                    </div>
                </div>

                <div class="report-grid">
                    <div class="report-card">
                        <span>Total Registered Users</span>
                        <h2 id="reportUsers">5</h2>
                    </div>

                    <div class="report-card">
                        <span>Available Services</span>
                        <h2 id="reportServices">3</h2>
                    </div>

                    <div class="report-card">
                        <span>Scheduled Appointments</span>
                        <h2>12</h2>
                    </div>
                </div>

                <button type="button" class="primary-button" id="printReport">
                    Print Report
                </button>
            </section>

            <footer>
                © 2026 CareQueue. All rights reserved.
            </footer>

        </div>
    </main>
</div>

<script src="admin-dashboard.js"></script>
</body>
</html>
