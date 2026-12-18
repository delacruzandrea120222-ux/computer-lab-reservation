
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import ExcelJS from "exceljs";

import app from "../src/app.js";
import db from "../src/db/database.js";

let server;
let baseUrl;

let studentId;
let adminId;
let laboratoryId;

let studentCookie;
let adminCookie;

const testRunId = `${Date.now()}-${process.pid}`;

const studentEmail = `computer-unit-student-${testRunId}@example.com`;
const adminEmail = `computer-unit-admin-${testRunId}@example.com`;

const password = "ComputerUnitTest123";

async function loginUser(email) {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email,
      password
    })
  });

  assert.equal(response.status, 200);

  const cookie = response.headers.get("set-cookie");

  assert.ok(cookie);

  return cookie.split(";")[0];
}

async function apiRequest(endpoint, options = {}, cookie = null) {
  const headers = {
    ...(options.headers || {})
  };

  if (cookie) {
    headers.Cookie = cookie;
  }

  return fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers
  });
}

function unitBody(overrides = {}) {
  return {
    unit_name: "API Test Computer",
    unit_code: `API-PC-${testRunId}`,
    laboratory_id: laboratoryId,
    processor: "Intel Core i5",
    ram: "8GB",
    storage: "512GB SSD",
    status: "available",
    notes: "Computer Unit API Test",
    ...overrides
  };
}

async function createExcelBuffer(rows) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Computer Units");

  worksheet.columns = [
    { header: "Unit Code", key: "unit_code" },
    { header: "Computer Name", key: "unit_name" },
    { header: "Laboratory", key: "laboratory" },
    { header: "Processor", key: "processor" },
    { header: "RAM", key: "ram" },
    { header: "Storage", key: "storage" },
    { header: "Status", key: "status" },
    { header: "Notes", key: "notes" }
  ];

  worksheet.addRows(rows);

  return workbook.xlsx.writeBuffer();
}

async function uploadFile(
  endpoint,
  filename,
  content,
  cookie = adminCookie,
  contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
) {
  const formData = new FormData();

  const file = new Blob([content], {
    type: contentType
  });

  formData.append("file", file, filename);

  return apiRequest(
    endpoint,
    {
      method: "POST",
      body: formData
    },
    cookie
  );
}

// SET UP TEST ACCOUNTS, LABORATORY, AND SERVER
before(async () => {
  const hashedPassword = await bcrypt.hash(password, 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, ?)
  `);

  const studentResult = insertUser.run(
    "Computer Unit API Student",
    studentEmail,
    hashedPassword,
    "student"
  );

  studentId = Number(studentResult.lastInsertRowid);

  const adminResult = insertUser.run(
    "Computer Unit API Admin",
    adminEmail,
    hashedPassword,
    "admin"
  );

  adminId = Number(adminResult.lastInsertRowid);

  const labResult = db.prepare(`
    INSERT INTO laboratories (
      lab_name,
      room_number,
      capacity,
      status
    )
    VALUES (?, ?, ?, 'available')
  `).run(
    "Computer Unit API Test Laboratory",
    `CU-TEST-${testRunId}`,
    20
  );

  laboratoryId = Number(labResult.lastInsertRowid);

  server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  studentCookie = await loginUser(studentEmail);
  adminCookie = await loginUser(adminEmail);
});

// CLEAN UP TEST RECORDS
after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close(error => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  if (laboratoryId) {
    db.prepare(`
      DELETE FROM computer_units
      WHERE laboratory_id = ?
    `).run(laboratoryId);
  }

  if (studentId || adminId) {
    const userIds = [studentId, adminId].filter(Boolean);
    const placeholders = userIds.map(() => "?").join(", ");

    db.prepare(`
      DELETE FROM notifications
      WHERE user_id IN (${placeholders})
    `).run(...userIds);
  }

  if (studentId) {
    db.prepare("DELETE FROM users WHERE id = ?").run(studentId);
  }

  if (adminId) {
    db.prepare("DELETE FROM users WHERE id = ?").run(adminId);
  }

  if (laboratoryId) {
    db.prepare("DELETE FROM laboratories WHERE id = ?").run(laboratoryId);
  }
});

// 1. REJECT GET WITHOUT LOGIN
test("Computer Unit API: should reject retrieving units without login", async () => {
  const response = await apiRequest("/api/computer-units");

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 2. ALLOW STUDENT TO VIEW COMPUTER UNITS
test("Computer Unit API: should allow a student to retrieve all units", async () => {
  const response = await apiRequest(
    "/api/computer-units",
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.ok(Array.isArray(data.units));
});

// 3. ADMIN GET ALL COMPUTER UNITS
test("Computer Unit API: should allow an admin to retrieve all units", async () => {
  const response = await apiRequest(
    "/api/computer-units",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.ok(Array.isArray(data.units));
});

// 4. ADD COMPUTER UNIT
test("Computer Unit API: should successfully add a computer unit", async () => {
  const response = await apiRequest(
    "/api/computer-units",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(unitBody())
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 201);
  assert.equal(data.success, true);
  assert.ok(data.unitId);

  const savedUnit = db.prepare(`
    SELECT * FROM computer_units WHERE id = ?
  `).get(data.unitId);

  assert.ok(savedUnit);
  assert.equal(savedUnit.unit_name, "API Test Computer");
  assert.equal(savedUnit.status, "available");
});

// 5. REJECT ADD WITHOUT REQUIRED FIELDS
test("Computer Unit API: should reject adding a unit with missing fields", async () => {
  const response = await apiRequest(
    "/api/computer-units",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        unit_name: "Incomplete Computer"
      })
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 6. REJECT INVALID LABORATORY
test("Computer Unit API: should reject an invalid laboratory ID", async () => {
  const response = await apiRequest(
    "/api/computer-units",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        unitBody({
          unit_code: `INVALID-LAB-${testRunId}`,
          laboratory_id: 999999999
        })
      )
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 404);
  assert.equal(data.success, false);
});

// 7. REJECT INVALID STATUS
test("Computer Unit API: should reject an invalid computer unit status", async () => {
  const response = await apiRequest(
    "/api/computer-units",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        unitBody({
          unit_code: `INVALID-STATUS-${testRunId}`,
          status: "broken"
        })
      )
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 8. REJECT DUPLICATE UNIT CODE
test("Computer Unit API: should reject a duplicate unit code", async () => {
  const duplicateCode = `DUPLICATE-${testRunId}`;

  db.prepare(`
    INSERT INTO computer_units (
      unit_name,
      unit_code,
      laboratory_id
    )
    VALUES (?, ?, ?)
  `).run(
    "Existing Computer",
    duplicateCode,
    laboratoryId
  );

  const response = await apiRequest(
    "/api/computer-units",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        unitBody({
          unit_code: duplicateCode
        })
      )
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 409);
  assert.equal(data.success, false);
});

// 9. REJECT STUDENT ADDING COMPUTER UNIT
test("Computer Unit API: should reject a student adding a computer unit", async () => {
  const response = await apiRequest(
    "/api/computer-units",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(unitBody())
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});

// 10. UPDATE COMPUTER UNIT
test("Computer Unit API: should successfully update a computer unit", async () => {
  const result = db.prepare(`
    INSERT INTO computer_units (
      unit_name,
      unit_code,
      laboratory_id,
      status
    )
    VALUES (?, ?, ?, ?)
  `).run(
    "Old Computer Name",
    `UPDATE-PC-${testRunId}`,
    laboratoryId,
    "available"
  );

  const unitId = Number(result.lastInsertRowid);

  const response = await apiRequest(
    `/api/computer-units/${unitId}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        unitBody({
          unit_name: "Updated Computer Name",
          unit_code: `UPDATED-PC-${testRunId}`,
          status: "maintenance"
        })
      )
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  const savedUnit = db.prepare(`
    SELECT * FROM computer_units WHERE id = ?
  `).get(unitId);

  assert.equal(savedUnit.unit_name, "Updated Computer Name");
  assert.equal(savedUnit.unit_code, `UPDATED-PC-${testRunId}`);
  assert.equal(savedUnit.status, "maintenance");
});

// 11. REJECT UPDATE WITH MISSING FIELDS
test("Computer Unit API: should reject updating a unit with missing fields", async () => {
  const response = await apiRequest(
    "/api/computer-units/1",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        unit_name: "Incomplete Update"
      })
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 12. REJECT UPDATE WITH INVALID STATUS
test("Computer Unit API: should reject an invalid update status", async () => {
  const response = await apiRequest(
    "/api/computer-units/1",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        unitBody({
          status: "broken"
        })
      )
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 13. REJECT UPDATE WITH DUPLICATE CODE
test("Computer Unit API: should reject updating a unit with an existing code", async () => {
  const first = db.prepare(`
    INSERT INTO computer_units (
      unit_name, unit_code, laboratory_id
    )
    VALUES (?, ?, ?)
  `).run(
    "First Computer",
    `FIRST-PC-${testRunId}`,
    laboratoryId
  );

  const second = db.prepare(`
    INSERT INTO computer_units (
      unit_name, unit_code, laboratory_id
    )
    VALUES (?, ?, ?)
  `).run(
    "Second Computer",
    `SECOND-PC-${testRunId}`,
    laboratoryId
  );

  const response = await apiRequest(
    `/api/computer-units/${second.lastInsertRowid}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        unitBody({
          unit_code: `FIRST-PC-${testRunId}`
        })
      )
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 409);
  assert.equal(data.success, false);

  assert.ok(first.lastInsertRowid);
});

// 14. REJECT UPDATE OF NONEXISTENT UNIT
test("Computer Unit API: should reject updating a nonexistent unit", async () => {
  const response = await apiRequest(
    "/api/computer-units/999999999",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(unitBody())
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 404);
  assert.equal(data.success, false);
});

// 15. DELETE COMPUTER UNIT
test("Computer Unit API: should successfully delete a computer unit", async () => {
  const result = db.prepare(`
    INSERT INTO computer_units (
      unit_name,
      unit_code,
      laboratory_id
    )
    VALUES (?, ?, ?)
  `).run(
    "Computer To Delete",
    `DELETE-PC-${testRunId}`,
    laboratoryId
  );

  const unitId = Number(result.lastInsertRowid);

  const response = await apiRequest(
    `/api/computer-units/${unitId}`,
    {
      method: "DELETE"
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  const deletedUnit = db.prepare(`
    SELECT id FROM computer_units WHERE id = ?
  `).get(unitId);

  assert.equal(deletedUnit, undefined);
});

// 16. REJECT DELETE OF NONEXISTENT UNIT
test("Computer Unit API: should reject deleting a nonexistent unit", async () => {
  const response = await apiRequest(
    "/api/computer-units/999999999",
    {
      method: "DELETE"
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 404);
  assert.equal(data.success, false);
});

// 17. REJECT DELETE WITHOUT ADMIN ACCESS
test("Computer Unit API: should reject a student deleting a computer unit", async () => {
  const response = await apiRequest(
    "/api/computer-units/1",
    {
      method: "DELETE"
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});

// 18. BULK IMPORT WITHOUT FILE
test("Computer Unit API: should reject bulk import without a file", async () => {
  const response = await apiRequest(
    "/api/computer-units/import",
    {
      method: "POST"
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 19. BULK IMPORT VALID EXCEL FILE
test("Computer Unit API: should successfully import valid Excel records", async () => {
  const buffer = await createExcelBuffer([
    {
      unit_code: `IMPORT-PC-1-${testRunId}`,
      unit_name: "Imported Computer 1",
      laboratory: `CU-TEST-${testRunId}`,
      processor: "Intel Core i5",
      ram: "8GB",
      storage: "512GB SSD",
      status: "available",
      notes: "Imported by automated test"
    },
    {
      unit_code: `IMPORT-PC-2-${testRunId}`,
      unit_name: "Imported Computer 2",
      laboratory: String(laboratoryId),
      processor: "Intel Core i3",
      ram: "8GB",
      storage: "256GB SSD",
      status: "maintenance",
      notes: ""
    }
  ]);

  const response = await uploadFile(
    "/api/computer-units/import",
    "computer-units.xlsx",
    buffer
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.importedCount, 2);
  assert.equal(data.skippedCount, 0);
  assert.equal(data.totalRows, 2);

  const imported = db.prepare(`
    SELECT COUNT(*) AS total
    FROM computer_units
    WHERE unit_code IN (?, ?)
  `).get(
    `IMPORT-PC-1-${testRunId}`,
    `IMPORT-PC-2-${testRunId}`
  );

  assert.equal(imported.total, 2);
});

// 20. BULK IMPORT WITH INVALID AND DUPLICATE ROWS
test("Computer Unit API: should skip invalid and duplicate Excel rows", async () => {
  const duplicateCode = `IMPORT-DUP-${testRunId}`;

  db.prepare(`
    INSERT INTO computer_units (
      unit_name,
      unit_code,
      laboratory_id
    )
    VALUES (?, ?, ?)
  `).run(
    "Existing Import Computer",
    duplicateCode,
    laboratoryId
  );

  const buffer = await createExcelBuffer([
    {
      unit_code: duplicateCode,
      unit_name: "Duplicate Computer",
      laboratory: String(laboratoryId),
      status: "available"
    },
    {
      unit_code: `IMPORT-INVALID-${testRunId}`,
      unit_name: "Invalid Computer",
      laboratory: "NONEXISTENT-LAB",
      status: "available"
    },
    {
      unit_code: `IMPORT-VALID-${testRunId}`,
      unit_name: "Valid Imported Computer",
      laboratory: String(laboratoryId),
      status: "in_use"
    }
  ]);

  const response = await uploadFile(
    "/api/computer-units/import",
    "mixed-computer-units.xlsx",
    buffer
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.importedCount, 1);
  assert.equal(data.skippedCount, 2);
  assert.equal(data.totalRows, 3);
  assert.equal(data.errors.length, 2);

  assert.ok(
    data.errors.some(error =>
      error.errors.some(message => message.includes("already exists"))
    )
  );

  assert.ok(
    data.errors.some(error =>
      error.errors.some(message => message.includes("does not exist"))
    )
  );
});

// 21. BULK IMPORT CSV FILE
test("Computer Unit API: should successfully import a valid CSV file", async () => {
  const csvContent = [
    "Unit Code,Computer Name,Laboratory,Processor,RAM,Storage,Status,Notes",
    `CSV-PC-${testRunId},CSV Test Computer,${laboratoryId},Intel Core i5,8GB,512GB SSD,available,CSV API Test`
  ].join("\n");

  const response = await uploadFile(
    "/api/computer-units/import",
    "computer-units.csv",
    csvContent,
    adminCookie,
    "text/csv"
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.importedCount, 1);
  assert.equal(data.skippedCount, 0);

  const savedUnit = db.prepare(`
    SELECT * FROM computer_units
    WHERE unit_code = ?
  `).get(`CSV-PC-${testRunId}`);

  assert.ok(savedUnit);
  assert.equal(savedUnit.unit_name, "CSV Test Computer");
});

// 22. REJECT STUDENT BULK IMPORT
test("Computer Unit API: should reject a student attempting bulk import", async () => {
  const response = await apiRequest(
    "/api/computer-units/import",
    {
      method: "POST"
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});

// 23. DOWNLOAD EXCEL TEMPLATE
test("Computer Unit API: should allow an admin to download the Excel template", async () => {
  const response = await apiRequest(
    "/api/computer-units/template",
    {},
    adminCookie
  );

  assert.equal(response.status, 200);

  assert.match(
    response.headers.get("content-type"),
    /spreadsheetml/
  );

  assert.match(
    response.headers.get("content-disposition"),
    /computer-unit-template\.xlsx/
  );

  const buffer = await response.arrayBuffer();

  assert.ok(buffer.byteLength > 0);

  const workbook = new ExcelJS.Workbook();

  await workbook.xlsx.load(Buffer.from(buffer));

  const worksheet = workbook.getWorksheet("Computer Units");

  assert.ok(worksheet);
  assert.equal(worksheet.getRow(1).getCell(1).value, "Unit Code");
  assert.equal(worksheet.getRow(1).getCell(2).value, "Computer Name");
  assert.equal(worksheet.rowCount, 4);
});

// 24. REJECT TEMPLATE DOWNLOAD WITHOUT LOGIN
test("Computer Unit API: should reject template download without login", async () => {
  const response = await apiRequest(
    "/api/computer-units/template"
  );

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 25. REJECT STUDENT TEMPLATE DOWNLOAD
test("Computer Unit API: should reject a student downloading the template", async () => {
  const response = await apiRequest(
    "/api/computer-units/template",
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});
