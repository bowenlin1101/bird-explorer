const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 8080;

// Load bird data when the server starts
const birds = JSON.parse(
    fs.readFileSync(path.join(__dirname, "data", "avilist.json"), "utf8")
);

app.use(express.static(path.join(__dirname, "../client")));

// GET first 20 birds
app.get("/api/birds", (req, res) => {
    const first20 = Object.fromEntries(
        Object.entries(birds).slice(0, 20)
    );

    res.json(first20);
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});