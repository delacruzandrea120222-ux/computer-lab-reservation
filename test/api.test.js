
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import app from "../src/app.js";
import db from "../src/db/database.js";

let server;
let baseUrl;
let sessionCookie = "";

const testEmail = "api-test-student@computerlab.com";

// START TEMPORARY SERVER
before(async () => {
  db.prepare(
    "DELETE FROM users WHERE email = ?"
  ).run(testEmail);

  server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
});

// STOP TEMPORARY SERVER AND CLEAN TEST ACCOUNT
after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  db.prepare(
    "DELETE FROM users WHERE email = ?"
  ).run(testEmail);
});

// 1. HEALTH CHECK
test("API: should return a successful health check", async () => {
  const response = await fetch(`${baseUrl}/api/health`);

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(
    data.message,
    "Computer Lab Reservation System is running!"
  );
});

// 2. CURRENT USER WITHOUT LOGIN
test("API: should reject current user request without login", async () => {
  const response = await fetch(`${baseUrl}/api/auth/me`);

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 3. REGISTER WITH MISSING FIELDS
test("API: should reject registration with missing fields", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: "",
      email: "",
      password: ""
    })
  });

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 4. SUCCESSFUL REGISTRATION
test("API: should successfully register a student", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: "API Test Student",
      email: testEmail,
      password: "ApiStudent123"
    })
  });

  const data = await response.json();

  assert.equal(response.status, 201);
  assert.equal(data.success, true);
  assert.equal(data.user.email, testEmail);
  assert.equal(data.user.role, "student");
});

// 5. LOGIN WITH INCORRECT PASSWORD
test("API: should reject login with an incorrect password", async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: testEmail,
      password: "WrongPassword123"
    })
  });

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 6. SUCCESSFUL LOGIN
test("API: should successfully login and create a session", async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: testEmail,
      password: "ApiStudent123"
    })
  });

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.user.email, testEmail);
  assert.equal(data.user.role, "student");

  const setCookie = response.headers.get("set-cookie");

  assert.ok(setCookie, "Login should return a session cookie.");

  sessionCookie = setCookie.split(";")[0];

  assert.ok(sessionCookie.startsWith("connect.sid="));
});

// 7. CURRENT USER WITH VALID SESSION
test("API: should return the logged-in user using the session cookie", async () => {
  assert.ok(sessionCookie, "A login session must exist first.");

  const response = await fetch(`${baseUrl}/api/auth/me`, {
    headers: {
      Cookie: sessionCookie
    }
  });

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.user.email, testEmail);
  assert.equal(data.user.role, "student");
});

// 8. SUCCESSFUL LOGOUT
test("API: should successfully logout and destroy the session", async () => {
  assert.ok(sessionCookie, "A login session must exist first.");

  const response = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: sessionCookie
    }
  });

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
});

// 9. VERIFY SESSION AFTER LOGOUT
test("API: should reject current user request after logout", async () => {
  const response = await fetch(`${baseUrl}/api/auth/me`, {
    headers: {
      Cookie: sessionCookie
    }
  });

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});
