// ============================================================================
// AUTHENTICATION ROUTES (/api/auth)
// Local accounts: register, log in, log out, current user, change password.
// ============================================================================

const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../db/database");
const authenticateToken = require("../middleware/authenticateToken");
const { publicUser, issueSession, clearSession } = require("../utils/session");
const {
    normalizeEmail,
    validateEmail,
    validateNickname,
    validatePassword
} = require("../utils/validation");

const router = express.Router();

const SALT_ROUNDS = 12;

const findUserByEmail = db.prepare("SELECT * FROM users WHERE email = ?");
const findUserById = db.prepare("SELECT * FROM users WHERE id = ?");

// POST /api/auth/register
router.post("/register", async (req, res) => {
    const { email, nickname, password } = req.body ?? {};

    if (
        typeof email !== "string" ||
        typeof nickname !== "string" ||
        typeof password !== "string"
    ) {
        return res.status(400).json({
            error: "Email, nickname, and password are required"
        });
    }

    // Normalize and validate input with the shared rules.
    const normalizedEmail = normalizeEmail(email);
    const trimmedNickname = nickname.trim();

    const validationError =
        validateEmail(normalizedEmail) ||
        validateNickname(trimmedNickname) ||
        validatePassword(password);

    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    try {
        if (findUserByEmail.get(normalizedEmail)) {
            return res.status(409).json({
                error: "An account with this email already exists. Log in instead, or use a different email."
            });
        }

        // bcrypt generates a random salt and stores it inside the hash.
        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

        const result = db.prepare(`
            INSERT INTO users (email, nickname, passwordHash)
            VALUES (?, ?, ?)
        `).run(normalizedEmail, trimmedNickname, passwordHash);

        const user = findUserById.get(result.lastInsertRowid);

        issueSession(res, user);
        res.status(201).json({ user: publicUser(user) });

    } catch (error) {
        // Handle concurrent attempts to register the same email.
        if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
            return res.status(409).json({
                error: "An account with this email already exists"
            });
        }

        console.error("Registration failed:", error);
        return res.status(500).json({ error: "Failed to register user" });
    }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
    const { email, password } = req.body ?? {};

    if (typeof email !== "string" || !email.trim()) {
        return res.status(400).json({ error: "Email is required" });
    }

    if (typeof password !== "string" || !password) {
        return res.status(400).json({ error: "Password is required" });
    }

    const user = findUserByEmail.get(normalizeEmail(email));

    // Accounts without a password hash (e.g. third-party logins) can never
    // log in with a password. The same message is used for an unknown email
    // and a wrong password so attackers cannot discover which emails exist.
    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(401).json({ error: "Login failed: invalid email or password" });
    }

    issueSession(res, user);
    res.json({ user: publicUser(user) });
});

// GET /api/auth/me - the logged-in user, used to restore a session.
router.get("/me", authenticateToken, (req, res) => {
    const user = findUserById.get(req.user.sub);

    if (!user) {
        return res.status(404).json({ error: "User not found" });
    }

    res.json({ user: publicUser(user) });
});

// POST /api/auth/password - change password after verifying the current one.
router.post("/password", authenticateToken, async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};

    const user = findUserById.get(req.user.sub);

    if (!user) {
        return res.status(404).json({ error: "User not found" });
    }

    if (!user.passwordHash) {
        return res.status(400).json({
            error: "This account signs in with a third-party service and has no password to change"
        });
    }

    if (typeof currentPassword !== "string" || !currentPassword) {
        return res.status(400).json({ error: "Current password is required" });
    }

    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
        return res.status(401).json({ error: "Password not changed: the current password is incorrect" });
    }

    const passwordError = validatePassword(newPassword);

    if (passwordError) {
        return res.status(400).json({ error: `New password is invalid: ${passwordError}` });
    }

    if (newPassword === currentPassword) {
        return res.status(400).json({ error: "The new password must be different from the current password" });
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    db.prepare("UPDATE users SET passwordHash = ? WHERE id = ?").run(passwordHash, user.id);

    res.json({ message: "Your password was changed. Use the new password next time you log in." });
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
    clearSession(res);
    res.json({ message: "Logged out successfully" });
});

module.exports = router;
