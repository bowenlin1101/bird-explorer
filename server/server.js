const express = require("express");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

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

//Access file that saves list data
const listsPath = path.join(__dirname, "data", "lists.json");

// Load lists into memory
let lists = JSON.parse(fs.readFileSync(listsPath, "utf8"));


// Serve frontend from client/
app.use(express.static(path.join(__dirname, "../client")));

app.use(express.json());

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

app.post("/api/lists", (req, res) => {
    const { name, description = "", birdIds = [] } = req.body ?? {};

    // Validate name
    if (typeof name !== "string" || !name.trim() || name.length > 100) {
        return res.status(400).json({
            error: "List name must be between 1 and 100 characters"
        });
    }

    // Validate description
    if (typeof description !== "string" || description.length > 500) {
        return res.status(400).json({
            error: "Description cannot exceed 500 characters"
        });
    }

    // Validate bird IDs
    if (
        !Array.isArray(birdIds) ||
        !birdIds.every(id => typeof id === "string" && Object.hasOwn(birds, id))
    ) {
        return res.status(400).json({
            error: "Invalid bird IDs"
        });
    }

    // Create list
    const newList = {
        id: randomUUID(),
        name: name.trim(),
        description: description.trim(),
        birdIds: [...new Set(birdIds)],
        comments: []
    };

    lists.push(newList);

    // Persist changes
    fs.writeFileSync(listsPath, JSON.stringify(lists, null, 2));

    res.status(201).json(newList);
});

app.get("/api/lists", (req, res) => {
    res.json(lists);
});

//Start server
app.listen(PORT, () => {
    console.log(`Bird Explorer running at http://localhost:${PORT}`);
});