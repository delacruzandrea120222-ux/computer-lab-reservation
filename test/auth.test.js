
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";

import db from "../src/db/database.js";

import {
  register,
  login,
  logout,
  getCurrentUser
} from "../src/controllers/authController.js";

// TEST ACCOUNTS
const existingEmail = "auth-existing-test@computerlab.com";
const loginEmail = "auth-login-test@computerlab.com";
const registeredEmail = "auth-register-test@computerlab.com";

// MOCK REQUEST
const createRequest = (body = {}, user = null) => ({
  body,
  session: {
    user,
    regenerate(callback) {
      callback(null);
    },
    save(callback) {
      callback(null);
    },
    destroy(callback) {
      callback(null);
    }
  }
});

// MOCK RESPONSE
const createResponse = () => {
  const res = {
    statusCode: 200,
    body: null,
    clearedCookie: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(data) {
      this.body = data;
      return this;
    },

    clearCookie(name) {
      this.clearedCookie = name;
      return this;
    }
  };

  return res;
};

// TEST DATABASE SETUP
before(async () => {
  db.prepare(`
    DELETE FROM users
    WHERE email IN (?, ?, ?)
  `).run(existingEmail, loginEmail, registeredEmail);

  const existingPassword = await bcrypt.hash("ExistingPass123", 10);
  const loginPassword = await bcrypt.hash("LoginPass123", 10);

  db.prepare(`
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, 'student')
  `).run("Existing Test User", existingEmail, existingPassword);

  db.prepare(`
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, 'student')
  `).run("Login Test User", loginEmail, loginPassword);
});

// TEST DATABASE CLEANUP
after(() => {
  db.prepare(`
    DELETE FROM users
    WHERE email IN (?, ?, ?)
  `).run(existingEmail, loginEmail, registeredEmail);
});

// 1. REGISTER: Reject missing required fields
test("Authentication: should reject registration with missing fields", async () => {
  const req = createRequest({
    name: "",
    email: "",
    password: ""
  });

  const res = createResponse();

  await register(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

// 2. REGISTER: Reject password shorter than 8 characters
test("Authentication: should reject a password shorter than 8 characters", async () => {
  const req = createRequest({
    name: "Test Student",
    email: "short-password-test@computerlab.com",
    password: "1234567"
  });

  const res = createResponse();

  await register(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

// 3. REGISTER: Reject an already registered email
test("Authentication: should reject an already registered email", async () => {
  const req = createRequest({
    name: "Duplicate User",
    email: existingEmail,
    password: "Password123"
  });

  const res = createResponse();

  await register(req, res);

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.success, false);
});

// 4. REGISTER: Successfully create a student account
test("Authentication: should successfully register a student", async () => {
  const req = createRequest({
    name: "New Test Student",
    email: registeredEmail,
    password: "StudentPass123"
  });

  const res = createResponse();

  await register(req, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.user.name, "New Test Student");
  assert.equal(res.body.user.email, registeredEmail);
  assert.equal(res.body.user.role, "student");

  // Password must not be returned in the response
  assert.equal(res.body.user.password, undefined);

  // Verify account was saved in the database
  const savedUser = db.prepare(
    "SELECT * FROM users WHERE email = ?"
  ).get(registeredEmail);

  assert.ok(savedUser);
  assert.notEqual(savedUser.password, "StudentPass123");

  const passwordMatches = await bcrypt.compare(
    "StudentPass123",
    savedUser.password
  );

  assert.equal(passwordMatches, true);
});

// 5. LOGIN: Reject missing email and password
test("Authentication: should reject login with missing credentials", async () => {
  const req = createRequest({
    email: "",
    password: ""
  });

  const res = createResponse();

  await login(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

// 6. LOGIN: Reject an email that does not exist
test("Authentication: should reject an unknown email", async () => {
  const req = createRequest({
    email: "unknown-auth-test@computerlab.com",
    password: "Password123"
  });

  const res = createResponse();

  await login(req, res);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
});

// 7. LOGIN: Reject an incorrect password
test("Authentication: should reject an incorrect password", async () => {
  const req = createRequest({
    email: loginEmail,
    password: "WrongPassword123"
  });

  const res = createResponse();

  await login(req, res);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
});

// 8. LOGIN: Successfully authenticate a user
test("Authentication: should successfully login with valid credentials", async () => {
  const req = createRequest({
    email: loginEmail.toUpperCase(),
    password: "LoginPass123"
  });

  const res = createResponse();

  await login(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.user.email, loginEmail);
  assert.equal(res.body.user.role, "student");
  assert.equal(req.session.user.id, res.body.user.id);
});

// 9. CURRENT USER: Reject a user without a session
test("Authentication: should reject a user who is not logged in", () => {
  const req = createRequest();
  const res = createResponse();

  getCurrentUser(req, res);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
});

// 10. CURRENT USER: Return the logged-in user
test("Authentication: should return the current logged-in user", () => {
  const testUser = {
    id: 100,
    name: "Test Student",
    email: "current-user-test@computerlab.com",
    role: "student"
  };

  const req = createRequest({}, testUser);
  const res = createResponse();

  getCurrentUser(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(res.body.user, testUser);
});

// 11. LOGOUT: Successfully destroy the session
test("Authentication: should successfully logout and clear the session cookie", () => {
  const req = createRequest();
  const res = createResponse();

  logout(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.clearedCookie, "connect.sid");
});
