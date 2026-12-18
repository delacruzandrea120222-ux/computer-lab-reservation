
import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Railway: /data/computer_lab.db
// Local development: src/db/computer_lab.db
const dbPath =
  process.env.DATABASE_PATH ||
  path.join(__dirname, "computer_lab.db");

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);

db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student'
      CHECK (role IN ('admin', 'student', 'staff')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS laboratories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lab_name TEXT NOT NULL,
    room_number TEXT NOT NULL,
    capacity INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'available'
      CHECK (status IN ('available', 'unavailable'))
  );

  CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    laboratory_id INTEGER NOT NULL,
    reservation_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    purpose TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (laboratory_id) REFERENCES laboratories(id)
  );

  CREATE TABLE IF NOT EXISTS issues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    laboratory_id INTEGER NOT NULL,
    issue_title TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'reported'
      CHECK (status IN ('reported', 'in_progress', 'resolved')),
    reported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (laboratory_id) REFERENCES laboratories(id)
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL
      CHECK (type IN ('reservation', 'issue')),
    related_id INTEGER NOT NULL,
    link TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0
      CHECK (is_read IN (0, 1)),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS computer_units (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unit_name TEXT NOT NULL,
    unit_code TEXT NOT NULL UNIQUE,
    laboratory_id INTEGER NOT NULL,
    processor TEXT,
    ram TEXT,
    storage TEXT,
    status TEXT NOT NULL DEFAULT 'available'
      CHECK (status IN ('available', 'in_use', 'maintenance')),
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (laboratory_id) REFERENCES laboratories(id)
  );

  CREATE INDEX IF NOT EXISTS idx_notifications_user
  ON notifications(user_id);

  CREATE INDEX IF NOT EXISTS idx_notifications_unread
  ON notifications(user_id, is_read);

  CREATE INDEX IF NOT EXISTS idx_computer_units_lab
  ON computer_units(laboratory_id);

  CREATE INDEX IF NOT EXISTS idx_computer_units_status
  ON computer_units(status);
`);

// DATABASE MIGRATION FOR ISSUE REPORTING
const issueColumns = db.prepare(
  "PRAGMA table_info(issues)"
).all();

const existingIssueColumns = issueColumns.map(column => column.name);

if (!existingIssueColumns.includes("priority_level")) {
  db.exec(`
    ALTER TABLE issues
    ADD COLUMN priority_level TEXT NOT NULL DEFAULT 'medium'
    CHECK (priority_level IN ('low', 'medium', 'high', 'critical'))
  `);
}

if (!existingIssueColumns.includes("computer_unit_id")) {
  db.exec(`
    ALTER TABLE issues
    ADD COLUMN computer_unit_id INTEGER
    REFERENCES computer_units(id) ON DELETE SET NULL
  `);
}

if (!existingIssueColumns.includes("admin_remarks")) {
  db.exec(`
    ALTER TABLE issues
    ADD COLUMN admin_remarks TEXT
  `);
}

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_issues_computer_unit
  ON issues(computer_unit_id);

  CREATE INDEX IF NOT EXISTS idx_issues_priority
  ON issues(priority_level);
`);

export default db;

console.log("Database connected successfully!");
console.log("Database path:", dbPath);
console.log("Database tables are ready!");
console.log("Issue reporting database migration completed!");
