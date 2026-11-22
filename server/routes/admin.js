// ============================================================================
// ADMIN ROUTES (/api/admin)
// Every route here requires a valid JWT and the admin role.
// ============================================================================

const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../db/database");
const authenticateToken = require("../middleware/authenticateToken");
const requireAdmin = require("../middleware/requireAdmin");
const { validatePassword, maskEmail } = require("../utils/validation");

const router = express.Router();
const SALT_ROUNDS = 12;

// Access control for the whole router, so it is not repeated per route.
router.use(authenticateToken, requireAdmin);

// Look up the target user from :id, or send an error and return null.
function findTargetUser(req, res) {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
        res.status(400).json({ error: "User ID must be a positive integer" });
        return null;
    }

    const user = db.prepare("SELECT id, nickname, role FROM users WHERE id = ?").get(id);

    if (!user) {
        res.status(404).json({ error: "User not found" });
        return null;
    }

    return user;
}

// GET /api/admin/users - all accounts, with emails masked.
router.get("/users", (req, res) => {
    const users = db.prepare(`
        SELECT id, email, nickname, role, createdAt
        FROM users
        ORDER BY id
    `).all();

    res.json(users.map(user => ({ ...user, email: maskEmail(user.email) })));
});

// PATCH /api/admin/users/:id/role - grant admin privilege.
router.patch("/users/:id/role", (req, res) => {
    const user = findTargetUser(req, res);
    if (!user) return;

    if (req.body?.role !== "admin") {
        return res.status(400).json({ error: 'Role must be "admin"' });
    }

    if (user.role === "admin") {
        return res.status(409).json({ error: `${user.nickname} is already an administrator` });
    }

    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(user.id);

    res.json({ message: `${user.nickname} is now an administrator` });
});

// POST /api/admin/users/:id/password - reset a user's password.
router.post("/users/:id/password", async (req, res) => {
    const user = findTargetUser(req, res);
    if (!user) return;

    const password = req.body?.password;
    const passwordError = validatePassword(password);

    if (passwordError) {
        return res.status(400).json({ error: passwordError });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    db.prepare("UPDATE users SET passwordHash = ? WHERE id = ?").run(passwordHash, user.id);

    res.json({ message: `Password for ${user.nickname} was reset` });
});

module.exports = router;
