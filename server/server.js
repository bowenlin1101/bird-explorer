const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 8080;
const PAGE_SIZE = 20;

//Load Bird Data
const birds = JSON.parse(
    fs.readFileSync(path.join(__dirname, "data", "avilist.json"), "utf8")
);

// Convert birds into an array of entries and sort alphabetically
const birdEntries = Object.entries(birds);

birdEntries.sort(([idA, a], [idB, b]) =>
    a.English_name.localeCompare(b.English_name) ||
    idA.localeCompare(idB)
);


// Serve frontend from client/
app.use(express.static(path.join(__dirname, "../client")));


// ========================================
// GET /api/birds
// Browse and search birds with pagination
// ========================================

app.get("/api/birds", (req, res) => {

    // Read query parameters
    const search = String(req.query.search ?? "").trim().toLowerCase();
    const page = Number(req.query.page ?? 1);

    // Validate page number
    if (!Number.isSafeInteger(page) || page < 1) {
        return res.status(400).json({
            error: "Page must be a positive integer"
        });
    }

    // Filter birds if a search query is provided. If not provide whole list
    const filtered = search
        ? birdEntries.filter(([id, bird]) =>
            bird.English_name.toLowerCase().includes(search) ||
            bird.Scientific_name.toLowerCase().includes(search)
        )
        : birdEntries;

    // Calculate pagination
    const total = filtered.length;
    const totalPages = Math.ceil(total / PAGE_SIZE);
    const start = (page - 1) * PAGE_SIZE;

    // Get the requested page
    const pageEntries = filtered.slice(start, start + PAGE_SIZE);

    // Return results
    res.json({
        data: Object.fromEntries(pageEntries),
        pagination: {
            page,
            pageSize: PAGE_SIZE,
            total,
            totalPages
        }
    });
});

//Start server
app.listen(PORT, () => {
    console.log(`Bird Explorer running at http://localhost:${PORT}`);
});