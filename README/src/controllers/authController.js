
import db from "../db/database.js";
import bcrypt from "bcrypt";

// REGISTER USER
export const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email, and password are required."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters."
      });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid name and email address."
      });
    }

    const existingUser = db.prepare(
      "SELECT id FROM users WHERE email = ?"
    ).get(normalizedEmail);

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = db.prepare(`
      INSERT INTO users (name, email, password, role)
      VALUES (?, ?, ?, 'student')
    `).run(normalizedName, normalizedEmail, hashedPassword);

    return res.status(201).json({
      success: true,
      message: "Registration successful!",
      user: {
        id: result.lastInsertRowid,
        name: normalizedName,
        email: normalizedEmail,
        role: "student"
      }
    });

  } catch (error) {
    console.error("Registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to register user."
    });
  }
};

// LOGIN USER
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = db.prepare(
      "SELECT * FROM users WHERE email = ?"
    ).get(normalizedEmail);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    req.session.regenerate((error) => {
      if (error) {
        console.error("Session regeneration error:", error);

        return res.status(500).json({
          success: false,
          message: "Unable to create login session."
        });
      }

      req.session.user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      };

      req.session.save((saveError) => {
        if (saveError) {
          console.error("Session save error:", saveError);

          return res.status(500).json({
            success: false,
            message: "Unable to save login session."
          });
        }

        return res.status(200).json({
          success: true,
          message: "Login successful!",
          user: req.session.user
        });
      });
    });

  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to login."
    });
  }
};

// LOGOUT USER
export const logout = (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error("Logout error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to logout."
      });
    }

    res.clearCookie("connect.sid");

    return res.status(200).json({
      success: true,
      message: "Logout successful!"
    });
  });
};

// GET CURRENT USER
export const getCurrentUser = (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({
      success: false,
      message: "You are not logged in."
    });
  }

  return res.status(200).json({
    success: true,
    user: req.session.user
  });
};

// UPDATE STUDENT PROFILE
export const updateStudentProfile = (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({
        success: false,
        message: "You are not logged in."
      });
    }

    if (req.session.user.role !== "student") {
      return res.status(403).json({
        success: false,
        message: "Only students can update this profile."
      });
    }

    const { name, email } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      !name.trim() ||
      !email.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required."
      });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address."
      });
    }

    const existingUser = db.prepare(`
      SELECT id
      FROM users
      WHERE email = ? AND id != ?
    `).get(normalizedEmail, req.session.user.id);

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "This email address is already used by another account."
      });
    }

    const result = db.prepare(`
      UPDATE users
      SET name = ?, email = ?
      WHERE id = ? AND role = 'student'
    `).run(
      normalizedName,
      normalizedEmail,
      req.session.user.id
    );

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Student account not found."
      });
    }

    // Synchronize the updated details with the active session
    req.session.user.name = normalizedName;
    req.session.user.email = normalizedEmail;

    const updatedUser = db.prepare(`
      SELECT id, name, email, role, created_at
      FROM users
      WHERE id = ?
    `).get(req.session.user.id);

    // Save the updated session before responding
    req.session.save((error) => {
      if (error) {
        console.error("Profile session save error:", error);

        return res.status(500).json({
          success: false,
          message: "Profile updated, but session could not be refreshed. Please log in again."
        });
      }

      return res.status(200).json({
        success: true,
        message: "Student profile updated successfully!",
        user: updatedUser
      });
    });

  } catch (error) {
    console.error("Student profile update error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update student profile."
    });
  }
};
