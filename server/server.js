// ============================================================================
// BIRD EXPLORER SERVER
// Wires middleware and route modules together. Settings are in config.js and
// server/.env; data access is in services/; routes are in routes/.
// ============================================================================

require("dotenv").config();
const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const { PORT, CLIENT_DIST_DIR } = require("./config");
const { sendError } = require("./utils/http");

const app = express();

app.use(express.static(CLIENT_DIST_DIR));
app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());

// API routes, grouped by who may use them.
app.use("/api/auth/oauth", require("./routes/oauth"));     // everyone
app.use("/api/auth", require("./routes/auth"));            // everyone / logged in
app.use("/api", require("./routes/birds"));                // everyone
app.use("/api/open/lists", require("./routes/publicLists")); // everyone
app.use("/api/lists", require("./routes/lists"));          // logged-in users
app.use("/api/admin", require("./routes/admin"));          // administrators

// ============================================================================
// FALLBACKS & ERROR HANDLING
// ============================================================================

// Unknown API routes get a JSON 404 instead of the front-end page.
app.use("/api", (req, res) => {
    sendError(res, 404, `No API route for ${req.method} ${req.originalUrl}`);
});

// Any other GET is a front-end page: serve the React app.
app.get(/.*/, (req, res) => {
    res.sendFile(path.join(CLIENT_DIST_DIR, "index.html"));
});

app.use((error, req, res, next) => {
    if (error.type === "entity.too.large") {
        return sendError(res, 413, "Request body exceeds the size limit");
    }

    if (error instanceof SyntaxError && error.status === 400) {
        return sendError(res, 400, "Invalid JSON request body");
    }

    console.error("Unexpected server error:", error);
    return sendError(res, 500, "Internal server error");
});


// ============================================================================
// SERVER STARTUP
// ============================================================================

app.listen(PORT, () => {
    console.log(`Bird Explorer listening on port ${PORT}`);
});