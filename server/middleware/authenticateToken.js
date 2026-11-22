const jwt = require("jsonwebtoken");
const { COOKIE_NAME } = require("../utils/session");

// Verifies the JWT in the session cookie and sets req.user = { sub, role }.
// Used by every route that requires a logged-in user.
function authenticateToken(req, res, next) {
    const token = req.cookies[COOKIE_NAME];

    if (!token) {
        return res.status(401).json({ error: "Authentication required. Please log in." });
    }

    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(401).json({ error: "Your session has expired or is invalid. Please log in again." });
        }

        req.user = user;
        next();
    });
}

module.exports = authenticateToken;
