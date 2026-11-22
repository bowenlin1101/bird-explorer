const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../db/database");
const authenticateToken = require("../middleware/authenticateToken");

const router = express.Router();

const SALT_ROUNDS = 12;

// POST /api/auth/register
router.post("/register", async (req, res) => {
    const { email, nickname, password } = req.body ?? {};

    // Validate parameter types
    if (
        typeof email !== "string" ||
        typeof nickname !== "string" ||
        typeof password !== "string"
    ) {
        return res.status(400).json({
            error: "Email, nickname, and password are required"
        });
    }

    // Normalize input
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedNickname = nickname.trim();

    // Validate email
    if (
        normalizedEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
        return res.status(400).json({
            error: "Invalid email address"
        });
    }

    // Validate nickname
    if (
        Array.from(trimmedNickname).length < 1 ||
        Array.from(trimmedNickname).length > 20
    ) {
        return res.status(400).json({
            error: "Nickname must be between 1 and 20 characters"
        });
    }

    // Validate password
    const passwordBytes = Buffer.byteLength(password, "utf8");

    if (
        password.length < 8 ||
        passwordBytes > 72
    ) {
        return res.status(400).json({
            error: "Password must be at least 8 characters and at most 72 UTF-8 bytes"
        });
    }

    try {
        // Check for an existing account
        const existingUser = db.prepare(
            "SELECT id FROM users WHERE email = ?"
        ).get(normalizedEmail);

        if (existingUser) {
            return res.status(409).json({
                error: "An account with this email already exists"
            });
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

        // Insert user into database
        const result = db.prepare(`
            INSERT INTO users (email, nickname, passwordHash)
            VALUES (?, ?, ?)
        `).run(normalizedEmail, trimmedNickname, passwordHash);

        // Retrieve newly created user
        const user = db.prepare(`
            SELECT id, email, nickname, role
            FROM users
            WHERE id = ?
        `).get(result.lastInsertRowid);

        const token = jwt.sign(
            { sub: user.id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: "1h" }
        );
        
        res.cookie("token", token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "strict",
            maxAge: 60 * 60 * 1000
        });
        
        res.status(201).json({
            user: {
                id: user.id,
                email: user.email,
                nickname: user.nickname,
                role: user.role
            }
        });

    } catch (error) {
        // Handle concurrent attempts to register the same email.
        if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
            return res.status(409).json({
                error: "An account with this email already exists"
            });
        }

        console.error("Registration failed:", error);

        return res.status(500).json({
            error: "Failed to register user"
        });
    }
});

const jwt = require("jsonwebtoken");

router.post("/login", (req, res) => {
  const { email, password } = req.body;

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  const user = db.prepare(`
    SELECT id, email, nickname, passwordHash, role
    FROM users
    WHERE email = ?
  `).get(email.trim().toLowerCase());

  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

    const token = jwt.sign(
        { sub: user.id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
    );

    res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 60 * 60 * 1000
    });

    res.json({
        user: {
            id: user.id,
            email: user.email,
            nickname: user.nickname,
            role: user.role
        }
    });
});

router.get("/me", authenticateToken, (req, res) => {
    const user = db.prepare(`
      SELECT id, email, nickname, role
      FROM users
      WHERE id = ?
    `).get(req.user.sub);
  
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }
  
    res.json({ user });
});

router.post("/logout", (req, res) => {
    res.clearCookie("token", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict"
    });

    res.json({ message: "Logged out successfully" });
});

module.exports = router;