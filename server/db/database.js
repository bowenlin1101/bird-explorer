const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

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

module.exports = db;