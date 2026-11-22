const db = require("../db/database");

// Must run after authenticateToken. The role is read from the database rather
// than the JWT so that granted privileges take effect immediately.
function requireAdmin(req, res, next) {
    const user = db.prepare("SELECT role FROM users WHERE id = ?").get(req.user.sub);

    if (!user || user.role !== "admin") {
        return res.status(403).json({ error: "Administrator privileges required" });
    }

    next();
}

module.exports = requireAdmin;
