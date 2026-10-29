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
    const order = String(req.query.order ?? "").trim().toLowerCase();
    const family = String(req.query.family ?? "").trim().toLowerCase();
    const familySearch = String(req.query.familySearch ?? "").trim().toLowerCase();
    const page = Number(req.query.page ?? 1);

    // Validate page number
    if (!Number.isSafeInteger(page) || page < 1) {
        return res.status(400).json({
            error: "Page must be a positive integer"
        });
    }

    // Validate query parameters
    if (
        [req.query.search, req.query.order, req.query.family].some(
            value => value !== undefined && typeof value !== "string"
        )
    ) {
        return res.status(400).json({
            error: "Search, order, and family must be strings"
        });
    }

    // Filter birds based on provided parameters
    const filtered = birdEntries.filter(([id, bird]) => {

        const matchesName =
            !search ||
            bird.English_name.toLowerCase().includes(search) ||
            bird.Scientific_name.toLowerCase().includes(search);

        const matchesOrder =
            !order ||
            bird.Order.toLowerCase() === order;

        const matchesFamily =
            !family ||
            bird.Family.toLowerCase() === family;

        const matchesFamilySearch =
            !familySearch ||
            bird.Family.toLowerCase().includes(familySearch) ||
            bird.Family_e.toLowerCase().includes(familySearch);

        const location = String(req.query.location ?? "").trim().toLowerCase();
        const matchesLocation =
            !location ||
            (bird.Range ?? "").toLowerCase().includes(location) ||
            (bird.Locality ?? "").toLowerCase().includes(location);

        const iucn = String(req.query.iucn ?? "").trim().toUpperCase();

        const validIucnCodes = ["LC", "NT", "VU", "EN", "CR", "EW", "EX", "DD", "NE"];
        if (iucn && !validIucnCodes.includes(iucn)) {
            return res.status(400).json({
                error: "Invalid IUCN code"
            });
        }
        const matchesIucn =
            !iucn || bird.IUCN?.toUpperCase() === iucn;

        return matchesName &&
            matchesOrder &&
            matchesFamily &&
            matchesFamilySearch &&
            matchesLocation &&
            matchesIucn;
    });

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

app.get("/api/birds/:id", (req, res) => {
    const id = req.params.id.toUpperCase();

    // Validate bird ID
    if (!/^[0-9A-F]{8}$/.test(id)) {
        return res.status(400).json({
            error: "Bird ID must be an 8-digit hexadecimal string"
        });
    }

    const bird = birds[id];

    if (!bird) {
        return res.status(404).json({
            error: "Bird not found"
        });
    }

    return res.json({
        id,
        ...bird
    });
});

app.get("/api/orders", (req, res) => {
    const orders = [...new Set(
        Object.values(birds).map(bird => bird.Order)
    )].sort();

    res.json(orders);
});

app.get("/api/orders/:order/families", (req, res) => {
    const order = req.params.order.toLowerCase();
    const language = Number(req.query.language ?? 0);

    if (language !== 0 && language !== 1) {
        return res.status(400).json({
            error: "Language must be 0 (Latin) or 1 (English)"
        });
    }

    const matchingBirds = Object.values(birds).filter(
        bird => bird.Order.toLowerCase() === order
    );

    if (matchingBirds.length === 0) {
        return res.status(404).json({
            error: "Order not found"
        });
    }

    const field = language === 0 ? "Family" : "Family_e";

    const families = [...new Set(
        matchingBirds.map(bird => bird[field])
    )].sort();

    res.json(families);
});

app.get("/api/lists", (req, res) => {
    res.json(lists);
});

app.get("/api/lists/:id", (req, res) => {
    const list = lists.find(list => list.id === Number(req.params.id));

    if (!list) {
        return res.status(404).json({
            error: "List not found"
        });
    }

    // Retrieve bird information using the stored IDs
    const listBirds = list.birdIds
        .filter(id => Object.hasOwn(birds, id))
        .map(id => ({
            id,
            ...birds[id]
        }));

    res.json({
        ...list,
        birds: listBirds
    });
});

app.post("/api/lists", (req, res) => {
    const { name, description = "", birdIds = [], private: isPrivate = true } = req.body ?? {};

    // Validate list name
    if (typeof name !== "string" || name.trim().length === 0) {
        return res.status(400).json({
            error: "List name is required"
        });
    }

    // List names must be unique (case-insensitive)
    const trimmedName = Array.from(name.trim()).slice(0, 20).join("");

    if (lists.some(list => list.name.toLowerCase() === trimmedName.toLowerCase())) {
        return res.status(409).json({
            error: "A list with this name already exists"
        });
    }

    // Validate remaining fields
    if (
        typeof description !== "string" ||
        typeof isPrivate !== "boolean" ||
        !Array.isArray(birdIds) ||
        !birdIds.every(id =>
            typeof id === "string" && Object.hasOwn(birds, id)
        )
    ) {
        return res.status(400).json({
            error: "Invalid list parameters"
        });
    }

    const uniqueBirdIds = [...new Set(birdIds)];

    if (uniqueBirdIds.length > 100) {
        return res.status(400).json({
            error: "A list cannot contain more than 100 birds"
        });
    }

    // Generate a unique numeric ID
    const id = lists.reduce(
        (max, list) => Math.max(max, list.id),
        0
    ) + 1;

    const now = new Date().toISOString();

    const newList = {
        id,
        name: trimmedName,
        description,
        createdAt: now,
        modifiedAt: now,
        private: isPrivate,
        birdIds: uniqueBirdIds,
        comment: "",
        ratings: [],
        comments: []
    };

    const updatedLists = [...lists, newList];

    try {
        fs.writeFileSync(listsPath, JSON.stringify(updatedLists, null, 2));
        lists = updatedLists;

        return res.status(201).json(newList);

    } catch (error) {
        console.error("Failed to create list:", error);

        return res.status(500).json({
            error: "Failed to save list"
        });
    }
});

app.patch("/api/lists/:id", (req, res) => {
    // Find the existing list
    const listIndex = lists.findIndex(list => list.id === Number(req.params.id));
    const name = req.body?.name;

    if (listIndex === -1) {
        return res.status(404).json({
            error: "List not found"
        });
    }

    let updatedName = lists[listIndex].name;

    if (name !== undefined) {
        if (typeof name !== "string" || name.trim().length === 0) {
            return res.status(400).json({
                error: "List name cannot be empty"
            });
        }

        // Truncate to 20 Unicode characters
        updatedName = Array.from(name.trim()).slice(0, 20).join("");

        // Check uniqueness, excluding the current list
        const nameExists = lists.some(list =>
            list.id !== lists[listIndex].id &&
            list.name.toLowerCase() === updatedName.toLowerCase()
        );

        if (nameExists) {
            return res.status(409).json({
                error: "A list with this name already exists"
            });
        }
    }

    // Retrieve bird IDs to add and remove
    const birdIds = req.body?.birdIds ?? [];
    const removeBirdIds = req.body?.removeBirdIds ?? [];

    // Validate bird IDs
    if (
        !Array.isArray(birdIds) ||
        !birdIds.every(id =>
            typeof id === "string" && Object.hasOwn(birds, id)
        ) ||
        !Array.isArray(removeBirdIds) ||
        !removeBirdIds.every(id =>
            typeof id === "string" && Object.hasOwn(birds, id)
        )
    ) {
        return res.status(400).json({
            error: "Invalid bird IDs"
        });
    }

    // Add new birds without duplicates
    const updatedBirdIds = new Set([
        ...lists[listIndex].birdIds,
        ...birdIds
    ]);

    // Remove specified birds
    for (const id of removeBirdIds) {
        updatedBirdIds.delete(id);
    }

    if (updatedBirdIds.size > 100) {
        return res.status(400).json({
            error: "A list cannot contain more than 100 birds"
        });
    }

    // Create the updated list
    const updatedList = {
        ...lists[listIndex],
        name: updatedName,
        birdIds: [...updatedBirdIds],
        modifiedAt: new Date().toISOString()
    };

    // Update the lists array
    const updatedLists = [...lists];
    updatedLists[listIndex] = updatedList;

    // Save changes to disk
    try {
        fs.writeFileSync(listsPath, JSON.stringify(updatedLists, null, 2));
        lists = updatedLists;

        return res.json(updatedList);

    } catch (error) {
        console.error("Failed to update list:", error);

        return res.status(500).json({
            error: "Failed to save list"
        });
    }
});

app.delete("/api/lists/:id", (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({
            error: "Invalid list ID"
        });
    }

    const listIndex = lists.findIndex(list => list.id === id);

    if (listIndex === -1) {
        return res.status(404).json({
            error: "List not found"
        });
    }

    const updatedLists = lists.filter(list => list.id !== id);

    try {
        fs.writeFileSync(listsPath, JSON.stringify(updatedLists, null, 2));
        lists = updatedLists;

        return res.status(204).end();

    } catch (error) {
        console.error("Failed to delete list:", error);

        return res.status(500).json({
            error: "Failed to delete list"
        });
    }
});


app.post("/api/lists/:id/comments", (req, res) => {
    // Find the list
    const listIndex = lists.findIndex(list => list.id === Number(req.params.id));

    if (listIndex === -1) {
        return res.status(404).json({
            error: "List not found"
        });
    }

    const { author, text } = req.body ?? {};

    // Validate comment
    if (
        typeof author !== "string" ||
        author.trim().length === 0 ||
        author.trim().length > 50 ||
        typeof text !== "string" ||
        text.trim().length === 0 ||
        text.trim().length > 500
    ) {
        return res.status(400).json({
            error: "Author must be 1–50 characters and comment must be 1–1000 characters"
        });
    }

    // Create the comment
    const newComment = {
        id: randomUUID(),
        author: author.trim(),
        text: text.trim(),
        createdAt: new Date().toISOString()
    };

    // Update the list
    const updatedList = {
        ...lists[listIndex],
        comments: [...lists[listIndex].comments, newComment]
    };

    const updatedLists = [...lists];
    updatedLists[listIndex] = updatedList;

    // Save to disk
    try {
        fs.writeFileSync(listsPath, JSON.stringify(updatedLists, null, 2));
        lists = updatedLists;

        return res.status(201).json(newComment);

    } catch (error) {
        console.error("Failed to save comment:", error);

        return res.status(500).json({
            error: "Failed to save comment"
        });
    }
});

app.patch("/api/lists/:listId/comments/:commentId", (req, res) => {
    const listIndex = lists.findIndex(
        list => list.id === Number(req.params.listId)
    );

    if (listIndex === -1) {
        return res.status(404).json({
            error: "List not found"
        });
    }

    const list = lists[listIndex];

    const commentIndex = list.comments.findIndex(
        comment => comment.id === req.params.commentId
    );

    if (commentIndex === -1) {
        return res.status(404).json({
            error: "Comment not found"
        });
    }

    const { text } = req.body ?? {};

    if (typeof text !== "string" || text.trim().length === 0) {
        return res.status(400).json({
            error: "Comment cannot be empty"
        });
    }

    // Truncate to 500 Unicode code points
    const updatedText = Array.from(text.trim()).slice(0, 500).join("");

    const updatedComment = {
        ...list.comments[commentIndex],
        text: updatedText
    };

    const updatedComments = [...list.comments];
    updatedComments[commentIndex] = updatedComment;

    const updatedList = {
        ...list,
        comments: updatedComments
    };

    const updatedLists = [...lists];
    updatedLists[listIndex] = updatedList;

    try {
        fs.writeFileSync(listsPath, JSON.stringify(updatedLists, null, 2));
        lists = updatedLists;

        return res.json(updatedComment);

    } catch (error) {
        console.error("Failed to update comment:", error);

        return res.status(500).json({
            error: "Failed to update comment"
        });
    }
});

app.post("/api/lists/:id/ratings", (req, res) => {
    const listIndex = lists.findIndex(
        list => list.id === Number(req.params.id)
    );

    if (listIndex === -1) {
        return res.status(404).json({
            error: "List not found"
        });
    }

    const rating = req.body?.rating;

    // Validate rating
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({
            error: "Rating must be an integer between 1 and 5"
        });
    }

    const updatedList = {
        ...lists[listIndex],
        ratings: [...lists[listIndex].ratings, rating]
    };

    const updatedLists = [...lists];
    updatedLists[listIndex] = updatedList;

    try {
        fs.writeFileSync(listsPath, JSON.stringify(updatedLists, null, 2));
        lists = updatedLists;

        return res.status(201).json({
            message: "Rating submitted successfully",
            ratings: updatedList.ratings
        });

    } catch (error) {
        console.error("Failed to save rating:", error);

        return res.status(500).json({
            error: "Failed to save rating"
        });
    }
});

app.patch("/api/lists/:id/privacy", (req, res) => {
    const listIndex = lists.findIndex(
        list => list.id === Number(req.params.id)
    );

    if (listIndex === -1) {
        return res.status(404).json({
            error: "List not found"
        });
    }

    const isPrivate = req.body?.private;

    if (typeof isPrivate !== "boolean") {
        return res.status(400).json({
            error: "Private must be a boolean (true or false)"
        });
    }

    const updatedList = {
        ...lists[listIndex],
        private: isPrivate,
        modifiedAt: new Date().toISOString()
    };

    const updatedLists = [...lists];
    updatedLists[listIndex] = updatedList;

    try {
        fs.writeFileSync(listsPath, JSON.stringify(updatedLists, null, 2));
        lists = updatedLists;

        return res.json(updatedList);

    } catch (error) {
        console.error("Failed to update privacy:", error);

        return res.status(500).json({
            error: "Failed to update list privacy"
        });
    }
});

//Start server
app.listen(PORT, () => {
    console.log(`Bird Explorer running at http://localhost:${PORT}`);
});