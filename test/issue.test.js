
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import db from "../src/db/database.js";
import { createIssue } from "../src/controllers/issueController.js";

let studentId;
let testLabId;
let anotherLabId;
let computerUnitId;

const uniqueCode = Date.now();

const createResponse = () => ({
  statusCode: 200,
  body: null,

  status(code) {
    this.statusCode = code;
    return this;
  },

  json(data) {
    this.body = data;
    return this;
  }
});

const createRequest = (overrides = {}) => ({
  session: {
    user: {
      id: studentId,
      name: "Test Student",
      role: "student"
    }
  },

  body: {
    laboratory_id: testLabId,
    issue_title: "Computer is not working",
    description: "The computer does not turn on.",
    priority_level: "medium"
  },

  ...overrides
});

// SETUP TEST DATA
before(() => {
  const student = db.prepare(`
    SELECT id
    FROM users
    WHERE role = 'student'
    LIMIT 1
  `).get();

  if (!student) {
    throw new Error("No student account found. Run npm run seed first.");
  }

  studentId = student.id;

  const firstLab = db.prepare(`
    INSERT INTO laboratories (
      lab_name,
      room_number,
      capacity,
      status
    )
    VALUES (?, ?, ?, 'available')
  `).run(
    `Issue Test Laboratory ${uniqueCode}`,
    `ISSUE-TEST-${uniqueCode}`,
    30
  );

  testLabId = Number(firstLab.lastInsertRowid);

  const secondLab = db.prepare(`
    INSERT INTO laboratories (
      lab_name,
      room_number,
      capacity,
      status
    )
    VALUES (?, ?, ?, 'available')
  `).run(
    `Another Issue Test Laboratory ${uniqueCode}`,
    `ISSUE-OTHER-${uniqueCode}`,
    30
  );

  anotherLabId = Number(secondLab.lastInsertRowid);

  const computer = db.prepare(`
    INSERT INTO computer_units (
      unit_name,
      unit_code,
      laboratory_id
    )
    VALUES (?, ?, ?)
  `).run(
    "Issue Test Computer",
    `ISSUE-PC-${uniqueCode}`,
    testLabId
  );

  computerUnitId = Number(computer.lastInsertRowid);
});

// CLEANUP TEST DATA
after(() => {
  if (testLabId && anotherLabId) {
    db.prepare(`
      DELETE FROM issues
      WHERE laboratory_id IN (?, ?)
    `).run(testLabId, anotherLabId);
  }

  if (computerUnitId) {
    db.prepare(`
      DELETE FROM computer_units
      WHERE id = ?
    `).run(computerUnitId);
  }

  if (testLabId) {
    db.prepare(`
      DELETE FROM laboratories
      WHERE id = ?
    `).run(testLabId);
  }

  if (anotherLabId) {
    db.prepare(`
      DELETE FROM laboratories
      WHERE id = ?
    `).run(anotherLabId);
  }
});

// 1. Reject users who are not logged in.
test("Issue: should reject users who are not logged in", () => {
  const req = createRequest({
    session: {}
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, "Please login first.");
});

// 2. Reject users who are not students.
test("Issue: should reject users who are not students", () => {
  const req = createRequest({
    session: {
      user: {
        id: studentId,
        role: "admin"
      }
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, "Student access required.");
});

// 3. Reject missing required fields.
test("Issue: should reject missing required fields", () => {
  const req = createRequest({
    body: {
      laboratory_id: testLabId,
      issue_title: "",
      description: ""
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

// 4. Reject blank issue title or description.
test("Issue: should reject blank issue title and description", () => {
  const req = createRequest({
    body: {
      laboratory_id: testLabId,
      issue_title: "   ",
      description: "   "
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 400);
});

// 5. Reject invalid laboratory ID.
test("Issue: should reject an invalid laboratory ID", () => {
  const req = createRequest({
    body: {
      laboratory_id: "invalid",
      issue_title: "Computer problem",
      description: "Computer is not working."
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(
    res.body.message,
    "Invalid laboratory selected."
  );
});

// 6. Ignore client-provided priority and calculate it automatically.
test("Issue: should automatically calculate priority instead of rejecting an invalid client priority", () => {
  const req = createRequest({
    body: {
      laboratory_id: testLabId,
      issue_title: "Computer problem",
      description: "Computer is not working.",
      priority_level: "urgent"
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.issue.priority_level, "high");
});

// 7. Reject a laboratory that does not exist.
test("Issue: should reject a laboratory that does not exist", () => {
  const req = createRequest({
    body: {
      laboratory_id: 99999999,
      issue_title: "Computer problem",
      description: "Computer is not working."
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 404);
  assert.equal(
    res.body.message,
    "Laboratory not found."
  );
});

// 8. Reject invalid computer unit ID.
test("Issue: should reject an invalid computer unit ID", () => {
  const req = createRequest({
    body: {
      laboratory_id: testLabId,
      computer_unit_id: "invalid",
      issue_title: "Computer problem",
      description: "Computer is not working."
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(
    res.body.message,
    "Invalid computer unit selected."
  );
});

// 9. Reject a computer unit that does not exist.
test("Issue: should reject a computer unit that does not exist", () => {
  const req = createRequest({
    body: {
      laboratory_id: testLabId,
      computer_unit_id: 99999999,
      issue_title: "Computer problem",
      description: "Computer is not working."
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 404);
  assert.equal(
    res.body.message,
    "Computer unit not found."
  );
});

// 10. Reject a computer unit belonging to another laboratory.
test("Issue: should reject a computer unit from another laboratory", () => {
  const req = createRequest({
    body: {
      laboratory_id: anotherLabId,
      computer_unit_id: computerUnitId,
      issue_title: "Computer problem",
      description: "Computer is not working."
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(
    res.body.message,
    "The selected computer does not belong to this laboratory."
  );
});

// 11. Successfully create an issue without a computer unit.
test("Issue: should successfully create a high-priority report without a computer unit", () => {
  const req = createRequest({
    body: {
      laboratory_id: testLabId,
      issue_title: "Keyboard is not working",
      description: "Some keyboard keys are not responding.",
      priority_level: "low"
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.success, true);
  assert.equal(
    res.body.message,
    "Issue report submitted successfully!"
  );

  assert.equal(
    res.body.issue.issue_title,
    "Keyboard is not working"
  );

  assert.equal(
    res.body.issue.description,
    "Some keyboard keys are not responding."
  );

  assert.equal(res.body.issue.priority_level, "high");
  assert.equal(res.body.issue.status, "reported");
  assert.equal(res.body.issue.computer_unit, null);

  const savedIssue = db.prepare(`
    SELECT *
    FROM issues
    WHERE id = ?
  `).get(res.body.issue.id);

  assert.ok(savedIssue);
  assert.equal(savedIssue.user_id, studentId);
  assert.equal(savedIssue.laboratory_id, testLabId);
  assert.equal(savedIssue.priority_level, "high");
  assert.equal(savedIssue.status, "reported");
});

// 12. Successfully create an issue with a computer unit.
test("Issue: should successfully create a high-priority report with a computer unit", () => {
  const req = createRequest({
    body: {
      laboratory_id: testLabId,
      computer_unit_id: computerUnitId,
      issue_title: "Broken monitor",
      description: "The monitor displays a black screen.",
      priority_level: "low"
    }
  });

  const res = createResponse();

  createIssue(req, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.success, true);
  assert.equal(
    res.body.issue.computer_unit,
    `ISSUE-PC-${uniqueCode}`
  );
  assert.equal(res.body.issue.priority_level, "high");
  assert.equal(res.body.issue.status, "reported");

  const savedIssue = db.prepare(`
    SELECT *
    FROM issues
    WHERE id = ?
  `).get(res.body.issue.id);

  assert.ok(savedIssue);
  assert.equal(savedIssue.computer_unit_id, computerUnitId);
  assert.equal(savedIssue.priority_level, "high");
});

// 13. Automatically determine all supported priority levels.
test("Issue: should automatically assign all supported priority levels based on issue details", () => {
  const cases = [
    {
      expected: "low",
      title: "Scratched computer case",
      description: "The computer case has a minor cosmetic scratch."
    },
    {
      expected: "medium",
      title: "Computer setup concern",
      description: "The computer needs a routine inspection."
    },
    {
      expected: "high",
      title: "Computer is not working",
      description: "The computer does not turn on."
    },
    {
      expected: "critical",
      title: "Smoke coming from computer",
      description: "There is smoke coming from the computer."
    }
  ];

  for (const item of cases) {
    const req = createRequest({
      body: {
        laboratory_id: testLabId,
        issue_title: item.title,
        description: item.description,
        priority_level: "medium"
      }
    });

    const res = createResponse();

    createIssue(req, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    assert.equal(
      res.body.issue.priority_level,
      item.expected,
      `Expected ${item.expected} priority for: ${item.title}`
    );
  }
});
