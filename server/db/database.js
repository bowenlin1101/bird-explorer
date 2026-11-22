const Database = require("better-sqlite3");
const bcrypt = require("bcrypt");
const path = require("path");
const fs = require("fs");
const {
    ADMIN_NICKNAME,
    normalizeEmail,
    validateEmail,
    validatePassword
} = require("../utils/validation");

const dataDir = path.join(__dirname, "../data");

// Ensure the data directory exists.
fs.mkdirSync(dataDir, { recursive: true });

// Open the database (or create it if it doesn't exist).
const db = new Database(path.join(dataDir, "birdexplorer.db"));

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Create the users table if it doesn't exist.
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        nickname TEXT NOT NULL,
        passwordHash TEXT,
        role TEXT NOT NULL DEFAULT 'user'
            CHECK (role IN ('user', 'admin')),
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
`);

// ============================================================================
// ADMINISTRATOR ACCOUNT
// The account with ADMIN_EMAIL is the designated site administrator. It is
// created on first start with ADMIN_PASSWORD, so it always has a password.
// ============================================================================

function seedAdmin() {
    const email = normalizeEmail(process.env.ADMIN_EMAIL);
    const emailError = validateEmail(email);

    if (emailError) {
        throw new Error(`ADMIN_EMAIL in server/.env is invalid: ${emailError}`);
    }

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);

    if (existing) {
        // Make sure the designated account keeps its admin role.
        db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(existing.id);
        return;
    }

    const password = process.env.ADMIN_PASSWORD;
    const passwordError = validatePassword(password);

    if (passwordError) {
        throw new Error(
            `ADMIN_PASSWORD in server/.env is required to create the admin account: ${passwordError}`
        );
    }

    db.prepare(`
        INSERT INTO users (email, nickname, passwordHash, role)
        VALUES (?, ?, ?, 'admin')
    `).run(email, ADMIN_NICKNAME, bcrypt.hashSync(password, 12));

    console.log(`Created administrator account "${ADMIN_NICKNAME}" (${email})`);
}

seedAdmin();

module.exports = db;
