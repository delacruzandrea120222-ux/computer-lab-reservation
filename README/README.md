
# Computer Lab Reservation System

A web-based Computer Lab Reservation System developed using Node.js, Express.js, SQLite, and JavaScript.

The system helps students reserve computer laboratory schedules, report computer-related issues, and monitor their requests. It also provides administrators and laboratory staff with tools for managing reservations, laboratories, computer units, issue reports, and system activities.

---

## 1. Project Title and Live URL

**Project Name:** Computer Lab Reservation System

**Course:** ELEC3 - Node.js Case Study Project

**Live System URL:** TODO - Add deployed application URL

**GitHub Repository:** https://github.com/delacruzandrea120222-ux/computer-lab-reservation

---

## 2. Problem, Objectives, and Target Users

### Problem Statement

Manual computer laboratory reservation and issue reporting can cause scheduling conflicts, delays in processing requests, and difficulty monitoring computer laboratory conditions.

The Computer Lab Reservation System provides a centralized platform to organize laboratory reservations, computer unit monitoring, and issue reporting.

### Objectives

- Allow students to create accounts and log in securely.
- Allow students to submit computer laboratory reservations.
- Prevent conflicting reservation schedules.
- Prevent reservations during Philippine public holidays.
- Allow administrators to approve or reject reservation requests.
- Allow students to report computer laboratory issues.
- Allow authorized personnel to monitor and update issue reports.
- Allow administrators to manage computer units and laboratories.
- Provide notifications for reservation and issue status updates.
- Generate reports and export records to CSV.

### Target Users

| User Role | Responsibilities |
|---|---|
| Administrator | Manage reservations, issue reports, computer units, reports, and system statistics. |
| Student | Register, log in, reserve laboratories, report issues, and view notifications. |
| Laboratory Staff | Monitor laboratory statistics, reservations, reported issues, and computer unit conditions. |

---

## 3. Features and Screenshots

### Authentication
- Student, administrator, and staff login.
- Account registration.
- Session-based authentication.
- Student profile management.
- Role-based access control.

### Student Features
- Student dashboard.
- Laboratory reservation.
- Reservation history.
- Reservation status monitoring.
- Issue reporting.
- Issue report history.
- Student profile editing.
- Notification management.

### Administrator Features
- Admin dashboard statistics.
- Reservation management.
- Reservation approval and rejection.
- Issue report management.
- Issue status updates.
- Computer unit management.
- Bulk computer unit import using Excel and CSV.
- Excel template download.
- Reports and CSV export.
- Laboratory overview.

### Laboratory Staff Features
- Staff dashboard.
- Laboratory statistics.
- Individual laboratory monitoring.
- Reservation and issue monitoring.
- Computer unit status monitoring.

### Additional Features
- Philippine public holiday integration.
- Reservation conflict checking.
- Notification system.
- Database seeding.
- Automated tests.

### Screenshots

TODO - Add screenshots of the following pages:

1. Home Page
2. Login and Registration
3. Student Dashboard
4. Reservation Page
5. Admin Dashboard
6. Staff Dashboard
7. Computer Unit Management
8. Issue Reports
9. Reports and Export
10. Notification Page

---

## 4. Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | JavaScript runtime |
| Express.js | Backend web framework |
| JavaScript | Application programming language |
| HTML5 | Web page structure |
| CSS3 | User interface styling |
| SQLite | Relational database |
| better-sqlite3 | SQLite database connection |
| bcrypt | Password hashing |
| express-session | Session management |
| Helmet | HTTP security headers |
| Multer | File upload handling |
| ExcelJS | Excel file processing |
| Node.js Test Runner | Automated testing |
| npm | Package and dependency management |
| Git and GitHub | Version control and collaboration |

---

## 5. System Architecture

The system uses a client-server architecture.

### Architecture Components

1. **Frontend** - HTML, CSS, and JavaScript pages located in the `public` directory.
2. **Backend** - Node.js and Express.js application.
3. **Routes** - Defines API endpoints and connects requests to controllers.
4. **Controllers** - Handles application logic and API responses.
5. **Database** - SQLite database managed through better-sqlite3.
6. **External API** - Nager.Date and its backup holiday API for Philippine public holiday information.
7. **Authentication** - Session-based login and role-based access control.

### Main Request Flow

User Browser
→ Express Application
→ API Routes
→ Controllers
→ SQLite Database
→ JSON Response
→ User Interface

### Architecture Documentation

Architecture page: `docs/architecture.html`

TODO - Create and include the architecture diagram in the repository and deployed application.

---


## 6. Course Topics Map

The following table maps the Node.js and JavaScript course topics to their actual implementation in this project.

| Course Topic | Implementation / Source File |
|---|---|
| JavaScript Fundamentals | Controllers, routes, and utility functions in `src/` |
| ES Modules | `src/server.js`, `src/app.js`, routes, controllers, and middleware |
| Functions and Methods | Controller functions and utility methods |
| Callback Functions | `src/middleware/logger.js` — EventEmitter listener using `requestEvents.on()` |
| Synchronous Operations | `src/db/database.js` and database operations using better-sqlite3 |
| Asynchronous Operations | Controllers using `async` and `await` |
| Promises | `src/middleware/logger.js` — `.then()`, `.catch()`, and `.finally()` |
| Error Handling | `src/middleware/errorHandler.js` and controller `try/catch` blocks |
| Express Middleware | `src/app.js` |
| Custom Request Logging Middleware | `src/middleware/logger.js` |
| Authentication Middleware | `src/middleware/auth.js` |
| Node.js File System Module | `src/middleware/logger.js` — `node:fs` |
| Node.js Path Module | `src/middleware/logger.js`, `src/app.js`, and `src/db/database.js` |
| Node.js Events Module | `src/middleware/logger.js` — `EventEmitter` |
| Node.js Crypto Module | `src/middleware/logger.js` — `randomUUID()` |
| Node.js URL Module | `src/app.js` and `src/db/database.js` — `fileURLToPath()` |
| Error Throwing | Controllers and database utility files using `throw new Error()` |
| Try/Catch/Finally | Controllers and database utility functions |
| REST API | `src/routes/` and `src/controllers/` |
| HTTP Methods | GET, POST, PATCH, PUT, and DELETE routes |
| JSON Handling | `src/app.js` — `express.json()` |
| SQLite Database | `src/db/database.js` |
| Password Hashing | `src/controllers/authController.js` |
| Session Management | `src/app.js` |
| File Upload | `src/routes/computerUnitRoutes.js` |
| External API Integration | `src/controllers/holidayController.js` |
| Automated Testing | `test/` |
| npm Scripts and Dependencies | `package.json` |
| Environment Variables | `.env` and `.env.example` |
| Git and GitHub | Project repository |

### CommonJS and ES Modules

This project uses ES Modules through `"type": "module"` in `package.json`.

CommonJS is another Node.js module system that uses `require()` and `module.exports`. ES Modules use `import` and `export`, which are the module syntax implemented throughout this project.

### Synchronous and Asynchronous Database Operations

The project uses better-sqlite3 for synchronous database operations. Asynchronous operations are used for tasks such as external API requests and other controller operations.

### Promise Handling

The request logger demonstrates Promise chaining using `.then()`, `.catch()`, and `.finally()` to handle asynchronous log file operations.

### Error Handling

The centralized error middleware handles application errors and returns consistent JSON error responses with appropriate HTTP status codes.

---

## 7. REST API Endpoint Table

Base URL for local development:

`http://localhost:3000`

All API endpoints use JSON responses unless the endpoint returns a downloadable file.

### Authentication API

Base path: `/api/auth`

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register an account |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/auth/me` | Get current authenticated user |
| PATCH | `/api/auth/profile` | Update student profile |

### Reservation API

Base path: `/api/reservations`

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/reservations` | Create a reservation |
| GET | `/api/reservations/my` | Get student's reservations |
| GET | `/api/reservations/all` | Get all reservations |
| PATCH | `/api/reservations/:id/status` | Approve or reject a reservation |

### Issue Report API

Base path: `/api/issues`

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/issues` | Submit an issue report |
| GET | `/api/issues/my` | Get student's issue reports |
| GET | `/api/issues/all` | Get all issue reports |
| PATCH | `/api/issues/:id/status` | Update issue report status |

### Notification API

Base path: `/api/notifications`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/notifications` | Get notifications |
| PATCH | `/api/notifications/:id/read` | Mark one notification as read |
| PATCH | `/api/notifications/read-all` | Mark all notifications as read |
| DELETE | `/api/notifications` | Clear all notifications |

### Administrator API

Base path: `/api/admin`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/admin/statistics` | Get administrator dashboard statistics |

### Computer Unit API

Base path: `/api/computer-units`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/computer-units` | Get all computer units |
| GET | `/api/computer-units/template` | Download Excel template |
| POST | `/api/computer-units` | Add a computer unit |
| POST | `/api/computer-units/import` | Bulk import computer units |
| PUT | `/api/computer-units/:id` | Update a computer unit |
| DELETE | `/api/computer-units/:id` | Delete a computer unit |

### Laboratory API

Base path: `/api/labs`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/labs` | Get all laboratories |

### Public Holiday API

Base path: `/api/holidays`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/holidays/:year` | Get Philippine public holidays for a year |

### Staff API

Base path: `/api/staff`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/staff/statistics` | Get staff dashboard statistics |
| GET | `/api/staff/laboratories/:id` | Get laboratory monitoring details |

### Reports API

Base path: `/api/admin/reports`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/admin/reports/reservations` | Get reservation reports |
| GET | `/api/admin/reports/issues` | Get issue reports |
| GET | `/api/admin/reports/laboratories` | Get laboratory summary |
| GET | `/api/admin/reports/export` | Export reports as CSV |

### System API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check server health |

---

## 8. External APIs

### Philippine Public Holidays

The system integrates with the Nager.Date API to retrieve Philippine public holidays and prevent reservations on public holidays.

**Primary API:**

`https://nagerholidays.com/api/v4/Holidays/PH/{year}`

**Backup API:**

`https://date.nager.at/api/v3/PublicHolidays/{year}/PH`

### Purpose

- Retrieve Philippine public holiday information.
- Validate reservation dates.
- Prevent reservations on public holidays.
- Provide a backup API when the primary service is unavailable.

### Error Handling

The application uses timeout handling and a backup holiday source. Reservation processing fails safely when holiday verification cannot be completed.

TODO - Add screenshots or test evidence of successful external API responses and failure handling.

---

## 9. Installation and Running the Project

### Prerequisites

- Node.js 22 LTS or newer
- npm
- Visual Studio Code (recommended)
- Git

### Clone the Repository

```bash
git clone https://github.com/delacruzandrea120222-ux/computer-lab-reservation.git
cd computer-lab-reservation
```

### Install Dependencies

```bash
npm install
```

### Configure Environment Variables

Create a `.env` file in the project root.

```env
PORT=3000
NODE_ENV=development
SESSION_SECRET=YOUR_RANDOM_SECRET
```

Never commit the actual `.env` file or production secrets to GitHub.

### Seed the Database

```bash
npm run seed
```

### Run in Development Mode

```bash
npm run dev
```

### Run in Production Mode

```bash
npm start
```

### Run Automated Tests

```bash
npm test
```

### Open the Application

`http://localhost:3000`

---

## 10. Environment Variables

| Variable | Description | Example |
|---|---|---|
| PORT | Server port | `3000` |
| NODE_ENV | Application environment | `development` |
| SESSION_SECRET | Secret used for session security | Use a random secret |

The `.env` file is excluded from Git using `.gitignore`.

The `.env.example` file provides a template for required environment variables.

---

## 11. Database and Sample Data

### Database

The project uses SQLite with better-sqlite3.

Database location:

`src/db/computer_lab.db`

### Sample Data

The project includes sample accounts for administrator, student, and laboratory staff roles.

Latest verified seed output:

| Database Record | Total |
|---|---:|
| Administrator Accounts | 21 |
| Student Accounts | 24 |
| Staff Accounts | 22 |
| Laboratories | 3 |
| Reservations | 22 |
| Issue Reports | 22 |
| Computer Units | 38 |
| Notifications | 24 |

Laboratories are configured as three actual computer laboratory rooms. Other sample records are generated through the seed script.

### Sample Login Accounts

| Role | Email |
|---|---|
| Administrator | `seed.admin01@computerlab.com` |
| Student | `seed.student01@computerlab.com` |
| Staff | `seed.staff01@computerlab.com` |

**Sample password:** `password123`

These are development and demonstration accounts. Change or disable sample credentials before public production use.

### Seed Command

```bash
npm run seed
```

The seed script creates sample accounts and records while avoiding duplicate sample entries.

---


## 12. Testing and Test Results

The project uses the built-in Node.js test runner.

### Run Tests

```bash
npm test
```

### Latest Verified Test Results

| Test Result | Total |
|---|---:|
| Total Tests | 126 |
| Passed | 126 |
| Failed | 0 |
| Cancelled | 0 |
| Skipped | 0 |
| Todo | 0 |

**Status:** All 126 automated tests passed in the latest verified test run.

### Saved Test Report

The complete test output is saved in:

`docs/test-results.txt`

To generate an updated test report in PowerShell:

```powershell
npm test *> docs/test-results.txt
```

### Test Evidence

A terminal screenshot showing the successful test results should be included in the project documentation before final submission.


---

## 13. Deployment

The application is intended to be deployed using a hosting provider that supports Node.js applications.

### Deployment Checklist

- Push the complete project to GitHub.
- Configure the production environment variables.
- Set a secure `SESSION_SECRET`.
- Configure the production database.
- Verify the external holiday API integration.
- Run the application using `npm start`.
- Test authentication and the main reservation workflow.
- Verify the deployed application URL.

**Hosting Provider:** TODO

**Live Application URL:** TODO

**Production Database:** TODO

Note: SQLite databases on temporary hosting storage may be reset when the hosting service restarts or redeploys. Use persistent storage or a suitable hosted database for production.

---


## 14. AI-Generated Code Comparison: AI Slop vs Engineered Code

This section evaluates the difference between an initial AI-generated implementation and the improved implementation reviewed and tested by the developers.

### Comparison Criteria

| Criteria | Initial AI-Generated Code | Engineered Implementation |
|---|---|---|
| Code Structure | Initial version to be documented | Organized routes, controllers, middleware, and database modules |
| Readability | Initial version to be documented | Organized files and clearly named functions |
| Validation | Initial version to be documented | Input validation in application workflows |
| Error Handling | Initial version to be documented | Centralized error middleware and controller error handling |
| Security | Initial version to be documented | Password hashing, sessions, and Helmet security middleware |
| User Experience | Initial version to be documented | Separate dashboards and workflows for admin, student, and staff |
| Responsiveness | Initial version to be documented | Responsive behavior to be verified and documented |
| Performance | Initial version to be documented | Performance comparison to be measured |
| Testing | Initial version to be documented | 126 automated tests passed |
| Documentation | Initial version to be documented | README and project documentation |

### Required Evidence

The following evidence must be added before final submission:

1. Screenshot of the initial AI-generated interface.
2. Screenshot of the improved interface.
3. Comparison of one complete user workflow.
4. Test results for both versions, if available.
5. Explanation of improvements made by the developers.

The comparison must be based on actual project evidence.


---

## 15. AI Usage Disclosure

AI tools were used as development assistance during the project.

They helped with:
- Understanding programming concepts.
- Reviewing and improving code.
- Debugging errors.
- Preparing test cases.
- Improving documentation.
- Reviewing system functionality.

The developers reviewed, modified, tested, and integrated the generated suggestions into the project.

The final implementation and project decisions remain the responsibility of the developers.

---


## 16. Contributors

This project was developed collaboratively by the following members:

| Contributor | GitHub Username | GitHub Profile | Main Contribution |
|---|---|---|---|
| Andrea Dela Cruz | `delacruzandrea120222-ux` | [GitHub Profile](https://github.com/delacruzandrea120222-ux) | System development, testing, and documentation |
| Alina Viray | `alinaviray07-netizen` | [GitHub Profile](https://github.com/alinaviray07-netizen) | System development, testing, and documentation |

Both members are expected to contribute through their own GitHub commits and participate in the project presentation and defense.


---

**Computer Lab Reservation System**

Developed for the ELEC3 Node.js Case Study Project.
