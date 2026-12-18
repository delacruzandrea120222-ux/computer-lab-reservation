
import db from "./database.js";
import bcrypt from "bcrypt";

const SAMPLE_PASSWORD = "password123";
const NAGER_DATE_API = "https://nagerholidays.com/api/v4";

function formatDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

async function getPublicHolidays(year) {
  const response = await fetch(
    `${NAGER_DATE_API}/Holidays/PH/${year}`
  );

  if (!response.ok) {
    throw new Error(
      `Unable to retrieve Philippine holidays for ${year}. HTTP ${response.status}`
    );
  }

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error(
      `Invalid holiday API response for ${year}. Expected an array.`
    );
  }

  return data.filter(holiday =>
    Array.isArray(holiday.holidayTypes) &&
    holiday.holidayTypes.includes("Public")
  );
}

async function seedDatabase() {
  try {
    console.log("Starting database seeding...");

    // 1. PREPARE SAMPLE RESERVATION DATES
    const sampleReservationRecords = [];
    const today = new Date();

    const reservationStatuses = [
      "pending",
      "approved",
      "approved",
      "rejected",
      "cancelled"
    ];

    for (let i = 0; i < 20; i++) {
      const reservationDate = new Date(today);
      reservationDate.setDate(reservationDate.getDate() + i + 1);

      const dateString = formatDate(reservationDate);
      const startHour = 8 + (i % 5) * 2;

      sampleReservationRecords.push({
        index: i,
        date: dateString,
        startTime: `${String(startHour).padStart(2, "0")}:00`,
        endTime: `${String(startHour + 1).padStart(2, "0")}:00`,
        purpose: `Sample reservation ${i + 1}`,
        status: reservationStatuses[i % reservationStatuses.length]
      });
    }

    // 2. GET EXISTING SAMPLE RESERVATIONS
    const existingSeedReservations = db.prepare(`
      SELECT
        r.id,
        r.reservation_date,
        r.purpose
      FROM reservations r
      INNER JOIN users u ON u.id = r.user_id
      WHERE u.email LIKE 'seed.student%@computerlab.com'
        AND r.purpose LIKE 'Sample reservation %'
    `).all();

    // 3. GET REQUIRED HOLIDAY YEARS
    const years = new Set();

    for (const reservation of existingSeedReservations) {
      const year = reservation.reservation_date.slice(0, 4);

      if (/^\d{4}$/.test(year)) {
        years.add(year);
      }
    }

    for (const reservation of sampleReservationRecords) {
      years.add(reservation.date.slice(0, 4));
    }

    // 4. CHECK PHILIPPINE PUBLIC HOLIDAYS
    const holidayDates = new Set();
    const holidayNames = new Map();

    for (const year of years) {
      console.log(`Checking Philippine public holidays for ${year}...`);

      const holidays = await getPublicHolidays(year);

      for (const holiday of holidays) {
        holidayDates.add(holiday.date);
        holidayNames.set(holiday.date, holiday.name);
      }
    }

    console.log("Public holiday checking completed.");

    // 5. HASH SAMPLE PASSWORD
    const hashedPassword = await bcrypt.hash(
      SAMPLE_PASSWORD,
      10
    );

    // 6. CREATE SAMPLE DATA
    const seedTransaction = db.transaction(() => {

      // CREATE SAMPLE ACCOUNTS
      const insertUser = db.prepare(`
        INSERT OR IGNORE INTO users (name, email, password, role)
        VALUES (?, ?, ?, ?)
      `);

      const roles = [
        { role: "admin", prefix: "admin", label: "Administrator" },
        { role: "student", prefix: "student", label: "Student" },
        { role: "staff", prefix: "staff", label: "Laboratory Staff" }
      ];

      for (const group of roles) {
        for (let i = 1; i <= 20; i++) {
          const number = String(i).padStart(2, "0");

          insertUser.run(
            `${group.label} ${number}`,
            `seed.${group.prefix}${number}@computerlab.com`,
            hashedPassword,
            group.role
          );
        }
      }

      // ENSURE THREE LABORATORIES EXIST
      const laboratories = [
        ["Computer Laboratory 1", "CL-01", 30, "available"],
        ["Computer Laboratory 2", "CL-02", 25, "available"],
        ["Computer Laboratory 3", "CL-03", 20, "available"]
      ];

      const insertLab = db.prepare(`
        INSERT INTO laboratories (lab_name, room_number, capacity, status)
        SELECT ?, ?, ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM laboratories WHERE room_number = ?
        )
      `);

      for (const lab of laboratories) {
        insertLab.run(...lab, lab[1]);
      }

      const labs = db.prepare(`
        SELECT id, room_number
        FROM laboratories
        ORDER BY id
      `).all();

      if (labs.length < 3) {
        throw new Error("Three laboratories are required.");
      }

      const selectedLabs = labs.slice(0, 3);

      // GET SAMPLE STUDENTS
      const students = db.prepare(`
        SELECT id
        FROM users
        WHERE email LIKE 'seed.student%@computerlab.com'
        ORDER BY email
      `).all();

      if (students.length < 20) {
        throw new Error("Unable to retrieve 20 sample students.");
      }

      // REMOVE SAMPLE RESERVATIONS ON PUBLIC HOLIDAYS
      const holidaySeedReservations = db.prepare(`
        SELECT
          r.id,
          r.reservation_date,
          r.purpose
        FROM reservations r
        INNER JOIN users u ON u.id = r.user_id
        WHERE u.email LIKE 'seed.student%@computerlab.com'
          AND r.purpose LIKE 'Sample reservation %'
      `).all().filter(reservation =>
        holidayDates.has(reservation.reservation_date)
      );

      const deleteNotifications = db.prepare(`
        DELETE FROM notifications
        WHERE type = 'reservation'
          AND related_id = ?
      `);

      const deleteReservation = db.prepare(`
        DELETE FROM reservations
        WHERE id = ?
      `);

      for (const reservation of holidaySeedReservations) {
        deleteNotifications.run(reservation.id);
        deleteReservation.run(reservation.id);

        console.log(
          `Removed holiday sample reservation: ${reservation.purpose} - ${reservation.reservation_date} (${holidayNames.get(reservation.reservation_date)})`
        );
      }

      // CREATE SAMPLE COMPUTER UNITS
      const insertComputer = db.prepare(`
        INSERT OR IGNORE INTO computer_units
        (unit_name, unit_code, laboratory_id, processor, ram, storage, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const computerStatuses = [
        "available",
        "available",
        "in_use",
        "maintenance"
      ];

      for (let i = 1; i <= 20; i++) {
        const number = String(i).padStart(3, "0");
        const lab = selectedLabs[(i - 1) % 3];

        insertComputer.run(
          `Sample Computer ${number}`,
          `SEED-PC-${number}`,
          lab.id,
          "Intel Core i5",
          "8GB",
          "256GB SSD",
          computerStatuses[(i - 1) % computerStatuses.length],
          "Automatically generated sample computer unit."
        );
      }

      const sampleComputers = db.prepare(`
        SELECT id, laboratory_id
        FROM computer_units
        WHERE unit_code LIKE 'SEED-PC-%'
        ORDER BY unit_code
      `).all();

      // CREATE SAMPLE RESERVATIONS
      const insertReservation = db.prepare(`
        INSERT INTO reservations
        (user_id, laboratory_id, reservation_date, start_time, end_time, purpose, status)
        SELECT ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM reservations
          WHERE user_id = ?
            AND laboratory_id = ?
            AND reservation_date = ?
            AND start_time = ?
            AND purpose = ?
        )
      `);

      let skippedHolidayReservations = 0;

      for (const record of sampleReservationRecords) {
        const student = students[record.index];
        const lab = selectedLabs[record.index % 3];

        if (holidayDates.has(record.date)) {
          skippedHolidayReservations++;

          console.log(
            `Skipped ${record.purpose}: ${record.date} - ${holidayNames.get(record.date)}`
          );

          continue;
        }

        insertReservation.run(
          student.id,
          lab.id,
          record.date,
          record.startTime,
          record.endTime,
          record.purpose,
          record.status,
          student.id,
          lab.id,
          record.date,
          record.startTime,
          record.purpose
        );
      }

      // CREATE SAMPLE ISSUE REPORTS
      const insertIssue = db.prepare(`
        INSERT INTO issues
        (user_id, laboratory_id, issue_title, description, status,
         priority_level, computer_unit_id, admin_remarks)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM issues
          WHERE user_id = ?
            AND issue_title = ?
        )
      `);

      const issueStatuses = [
        "reported",
        "in_progress",
        "resolved",
        "reported"
      ];

      const priorities = [
        "low",
        "medium",
        "high",
        "critical"
      ];

      for (let i = 0; i < 20; i++) {
        const student = students[i];
        const lab = selectedLabs[i % 3];

        const computer = sampleComputers.find(
          unit => unit.laboratory_id === lab.id
        );

        const issueTitle = `Sample Issue Report ${i + 1}`;
        const status = issueStatuses[i % issueStatuses.length];
        const priority = priorities[i % priorities.length];

        insertIssue.run(
          student.id,
          lab.id,
          issueTitle,
          `This is a sample issue report for testing purposes. Report number ${i + 1}.`,
          status,
          priority,
          computer ? computer.id : null,
          status === "resolved" ? "Sample issue resolved." : null,
          student.id,
          issueTitle
        );
      }

      // 7. CREATE SAMPLE RESERVATION NOTIFICATIONS
      const reservationNotifications = db.prepare(`
        SELECT
          r.id,
          r.user_id,
          r.reservation_date,
          r.status,
          l.lab_name
        FROM reservations r
        INNER JOIN users u ON u.id = r.user_id
        INNER JOIN laboratories l ON l.id = r.laboratory_id
        WHERE u.email LIKE 'seed.student%@computerlab.com'
          AND r.purpose LIKE 'Sample reservation %'
          AND r.status IN ('approved', 'rejected')
      `).all();

      const insertNotification = db.prepare(`
        INSERT INTO notifications (
          user_id,
          title,
          message,
          type,
          related_id,
          link
        )
        SELECT ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM notifications
          WHERE user_id = ?
            AND type = ?
            AND related_id = ?
            AND title = ?
        )
      `);

      for (const reservation of reservationNotifications) {
        const approved = reservation.status === "approved";

        const title = approved
          ? "Reservation Approved"
          : "Reservation Rejected";

        const message = approved
          ? `Your reservation for ${reservation.lab_name} on ${reservation.reservation_date} has been approved.`
          : `Your reservation for ${reservation.lab_name} on ${reservation.reservation_date} has been rejected.`;

        insertNotification.run(
          reservation.user_id,
          title,
          message,
          "reservation",
          reservation.id,
          "/my-reservations.html",
          reservation.user_id,
          "reservation",
          reservation.id,
          title
        );
      }

      // 8. CREATE SAMPLE ISSUE NOTIFICATIONS
      const issueNotifications = db.prepare(`
        SELECT
          i.id,
          i.user_id,
          i.issue_title,
          i.status,
          l.lab_name
        FROM issues i
        INNER JOIN users u ON u.id = i.user_id
        INNER JOIN laboratories l ON l.id = i.laboratory_id
        WHERE u.email LIKE 'seed.student%@computerlab.com'
          AND i.issue_title LIKE 'Sample Issue Report %'
          AND i.status IN ('in_progress', 'resolved')
      `).all();

      for (const issue of issueNotifications) {
        const inProgress = issue.status === "in_progress";

        const title = inProgress
          ? "Issue Report In Progress"
          : "Issue Report Resolved";

        const message = inProgress
          ? `Your issue report "${issue.issue_title}" for ${issue.lab_name} is now being worked on.`
          : `Your issue report "${issue.issue_title}" for ${issue.lab_name} has been resolved.`;

        insertNotification.run(
          issue.user_id,
          title,
          message,
          "issue",
          issue.id,
          "/my-issues.html",
          issue.user_id,
          "issue",
          issue.id,
          title
        );
      }

      return skippedHolidayReservations;
    });

    const skippedCount = seedTransaction();

    // 9. DISPLAY DATABASE COUNTS
    const counts = {
      admins: db.prepare(
        "SELECT COUNT(*) AS total FROM users WHERE role = 'admin'"
      ).get().total,

      students: db.prepare(
        "SELECT COUNT(*) AS total FROM users WHERE role = 'student'"
      ).get().total,

      staff: db.prepare(
        "SELECT COUNT(*) AS total FROM users WHERE role = 'staff'"
      ).get().total,

      laboratories: db.prepare(
        "SELECT COUNT(*) AS total FROM laboratories"
      ).get().total,

      reservations: db.prepare(
        "SELECT COUNT(*) AS total FROM reservations"
      ).get().total,

      issues: db.prepare(
        "SELECT COUNT(*) AS total FROM issues"
      ).get().total,

      computerUnits: db.prepare(
        "SELECT COUNT(*) AS total FROM computer_units"
      ).get().total,

      notifications: db.prepare(
        "SELECT COUNT(*) AS total FROM notifications"
      ).get().total
    };

    console.log("\nDATABASE SEEDING COMPLETED!");
    console.log("----------------------------------");
    console.log("Total Admins:", counts.admins);
    console.log("Total Students:", counts.students);
    console.log("Total Staff:", counts.staff);
    console.log("Total Laboratories:", counts.laboratories);
    console.log("Total Reservations:", counts.reservations);
    console.log("Total Issues:", counts.issues);
    console.log("Total Computer Units:", counts.computerUnits);
    console.log("Total Notifications:", counts.notifications);
    console.log("Holiday reservations skipped:", skippedCount);
    console.log("----------------------------------");
    console.log("Sample account password:", SAMPLE_PASSWORD);
    console.log("Sample account email format:");
    console.log("seed.admin01@computerlab.com");
    console.log("seed.student01@computerlab.com");
    console.log("seed.staff01@computerlab.com");
    console.log("----------------------------------");

  } catch (error) {
    console.error("Error during database seeding:", error);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

seedDatabase();
