// ============================================================================
// CONFIGURATION & DATA
// ============================================================================

const express = require("express");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

const app = express();

const PORT = 8080;
const PAGE_SIZE = 20;
const MAX_LIST_NAME = 20;
const MAX_DESCRIPTION = 500;
const MAX_BIRDS_PER_LIST = 100;
const MAX_COMMENT_AUTHOR = 50;
const MAX_COMMENT_LENGTH = 1000;

const IUCN_CODES = new Set([
    "LC", "NT", "VU", "EN", "CR", "EW", "EX", "DD", "NE"
]);

const DATA_DIR = path.join(__dirname, "data");
const LISTS_PATH = path.join(DATA_DIR, "lists.json");

const birds = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "avilist.json"), "utf8")
);

let lists = JSON.parse(fs.readFileSync(LISTS_PATH, "utf8"));

// Sort birds alphabetically once during startup.
const birdEntries = Object.entries(birds).sort(
    ([idA, a], [idB, b]) =>
        a.English_name.localeCompare(b.English_name) ||
        idA.localeCompare(idB)
);

// Serve frontend and parse JSON requests.
app.use(express.static(path.join(__dirname, "../client")));
app.use(express.json());


// ============================================================================
// UTILITIES
// ============================================================================

function sendError(res, status, message) {
    return res.status(status).json({ error: message });
}

function findListIndex(id) {
    return lists.findIndex(list => list.id === Number(id));
}

function isValidBirdId(id) {
    return typeof id === "string" && Object.hasOwn(birds, id);
}

function isValidBirdIdArray(ids) {
    return Array.isArray(ids) && ids.every(isValidBirdId);
}

function isValidText(value, maxLength) {
    return (
        typeof value === "string" &&
        value.trim().length > 0 &&
        [...value.trim()].length <= maxLength
    );
}

function isListNameTaken(name, excludeId = null) {
    return lists.some(list =>
        list.id !== excludeId &&
        list.name.toLowerCase() === name.toLowerCase()
    );
}

function getNextListId() {
    return lists.reduce(
        (max, list) => Math.max(max, list.id),
        0
    ) + 1;
}

// Persist changes before updating in-memory data.
function saveLists(updatedLists) {
    fs.writeFileSync(LISTS_PATH, JSON.stringify(updatedLists, null, 2));
    lists = updatedLists;
}

// Replace an existing list and persist the change.
function updateList(index, updatedList) {
    const updatedLists = [...lists];
    updatedLists[index] = updatedList;

    saveLists(updatedLists);
}

// Handle errors from file operations.
function handleSaveError(res, error, message) {
    console.error(message, error);
    return sendError(res, 500, message);
}

// Retrieve a list's birds with their full information.
function getListBirds(list) {
    return list.birdIds
        .filter(isValidBirdId)
        .map(id => ({ id, ...birds[id] }));
}


// ============================================================================
// BIRD SEARCH & PAGINATION
// ============================================================================

app.get("/api/birds", (req, res) => {
    const allowedFilters = [
        "search", "order", "family", "familySearch", "location", "iucn"
    ];

    // Validate query parameter types.
    if (allowedFilters.some(key =>
        req.query[key] !== undefined &&
        typeof req.query[key] !== "string"
    )) {
        return sendError(res, 400, "Search filters must be strings");
    }

    const page = Number(req.query.page ?? 1);

    if (!Number.isSafeInteger(page) || page < 1) {
        return sendError(res, 400, "Page must be a positive integer");
    }

    // Normalize filters.
    const filters = Object.fromEntries(
        allowedFilters.map(key => [
            key,
            String(req.query[key] ?? "").trim().toLowerCase()
        ])
    );

    const { search, order, family, familySearch, location } = filters;
    const iucn = filters.iucn.toUpperCase();

    // Validate IUCN before filtering.
    if (iucn && !IUCN_CODES.has(iucn)) {
        return sendError(res, 400, "Invalid IUCN code");
    }

    // Apply all active filters.
    const filtered = birdEntries.filter(([, bird]) =>
        (!search ||
            bird.English_name.toLowerCase().includes(search) ||
            bird.Scientific_name.toLowerCase().includes(search)) &&

        (!order ||
            bird.Order.toLowerCase() === order) &&

        (!family ||
            bird.Family.toLowerCase() === family) &&

        (!familySearch ||
            bird.Family.toLowerCase().includes(familySearch) ||
            bird.Family_e.toLowerCase().includes(familySearch)) &&

        (!location ||
            (bird.Range ?? "").toLowerCase().includes(location) ||
            (bird.Locality ?? "").toLowerCase().includes(location)) &&

        (!iucn ||
            bird.IUCN?.toUpperCase() === iucn)
    );

    // Pagination.
    const total = filtered.length;
    const totalPages = Math.ceil(total / PAGE_SIZE);
    const start = (page - 1) * PAGE_SIZE;

    res.json({
        data: Object.fromEntries(filtered.slice(start, start + PAGE_SIZE)),
        pagination: { page, pageSize: PAGE_SIZE, total, totalPages }
    });
});


// ============================================================================
// BIRD DETAILS
// ============================================================================

app.get("/api/birds/:id", (req, res) => {
    const id = req.params.id.toUpperCase();

    if (!/^[0-9A-F]{8}$/.test(id)) {
        return sendError(res, 400, "Bird ID must be an 8-digit hexadecimal string");
    }

    if (!isValidBirdId(id)) {
        return sendError(res, 404, "Bird not found");
    }

    res.json({ id, ...birds[id] });
});


// ============================================================================
// ORDERS & FAMILIES
// ============================================================================

app.get("/api/orders", (req, res) => {
    const orders = [...new Set(
        Object.values(birds).map(bird => bird.Order)
    )].sort();

    res.json(orders);
});

app.get("/api/orders/:order/families", (req, res) => {
    const order = req.params.order.toLowerCase();
    const language = Number(req.query.language ?? 0);

    if (![0, 1].includes(language)) {
        return sendError(res, 400, "Language must be 0 (Latin) or 1 (English)");
    }

    const matchingBirds = Object.values(birds).filter(
        bird => bird.Order.toLowerCase() === order
    );

    if (matchingBirds.length === 0) {
        return sendError(res, 404, "Order not found");
    }

    const field = language === 0 ? "Family" : "Family_e";

    const families = [...new Set(
        matchingBirds.map(bird => bird[field])
    )].sort();

    res.json(families);
});


// ============================================================================
// LISTS - RETRIEVAL
// ============================================================================

// Get all lists.
app.get("/api/lists", (req, res) => {
    res.json(lists);
});

// Get a specific list with bird details.
app.get("/api/lists/:id", (req, res) => {
    const index = findListIndex(req.params.id);

    if (index === -1) {
        return sendError(res, 404, "List not found");
    }

    const list = lists[index];

    res.json({
        ...list,
        birds: getListBirds(list)
    });
});


// ============================================================================
// LISTS - CREATION
// ============================================================================

app.post("/api/lists", (req, res) => {
    const {
        name,
        description = "",
        birdIds = [],
        private: isPrivate = true
    } = req.body ?? {};

    // Validate list name.
    if (!isValidText(name, MAX_LIST_NAME)) {
        return sendError(res, 400, "List name must be between 1 and 20 characters");
    }

    const trimmedName = name.trim();

    if (isListNameTaken(trimmedName)) {
        return sendError(res, 409, "A list with this name already exists");
    }

    // Validate remaining fields.
    if (
        typeof description !== "string" ||
        description.length > MAX_DESCRIPTION ||
        typeof isPrivate !== "boolean" ||
        !isValidBirdIdArray(birdIds)
    ) {
        return sendError(res, 400, "Invalid list parameters");
    }

    const uniqueBirdIds = [...new Set(birdIds)];

    if (uniqueBirdIds.length > MAX_BIRDS_PER_LIST) {
        return sendError(res, 400, "A list cannot contain more than 100 birds");
    }

    // Create list.
    const now = new Date().toISOString();

    const newList = {
        id: getNextListId(),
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

    try {
        saveLists([...lists, newList]);
        res.status(201).json(newList);

    } catch (error) {
        handleSaveError(res, error, "Failed to create list");
    }
});


// ============================================================================
// LISTS - UPDATING
// ============================================================================

app.patch("/api/lists/:id", (req, res) => {
    const index = findListIndex(req.params.id);

    if (index === -1) {
        return sendError(res, 404, "List not found");
    }

    const list = lists[index];
    const { name, birdIds = [], removeBirdIds = [] } = req.body ?? {};

    let updatedName = list.name;

    // Validate new name if provided.
    if (name !== undefined) {
        if (!isValidText(name, MAX_LIST_NAME)) {
            return sendError(res, 400, "List name must be between 1 and 20 characters");
        }

        updatedName = name.trim();

        if (isListNameTaken(updatedName, list.id)) {
            return sendError(res, 409, "A list with this name already exists");
        }
    }

    // Validate bird IDs.
    if (
        !isValidBirdIdArray(birdIds) ||
        !isValidBirdIdArray(removeBirdIds)
    ) {
        return sendError(res, 400, "Invalid bird IDs");
    }

    // Add and remove birds.
    const updatedBirdIds = new Set([...list.birdIds, ...birdIds]);

    for (const id of removeBirdIds) {
        updatedBirdIds.delete(id);
    }

    if (updatedBirdIds.size > MAX_BIRDS_PER_LIST) {
        return sendError(res, 400, "A list cannot contain more than 100 birds");
    }

    const updatedList = {
        ...list,
        name: updatedName,
        birdIds: [...updatedBirdIds],
        modifiedAt: new Date().toISOString()
    };

    try {
        updateList(index, updatedList);
        res.json(updatedList);

    } catch (error) {
        handleSaveError(res, error, "Failed to update list");
    }
});


// ============================================================================
// LISTS - DELETION
// ============================================================================

app.delete("/api/lists/:id", (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
        return sendError(res, 400, "Invalid list ID");
    }

    const index = findListIndex(id);

    if (index === -1) {
        return sendError(res, 404, "List not found");
    }

    try {
        saveLists(lists.filter(list => list.id !== id));
        res.status(204).end();

    } catch (error) {
        handleSaveError(res, error, "Failed to delete list");
    }
});


// ============================================================================
// COMMENTS - CREATION
// ============================================================================

app.post("/api/lists/:id/comments", (req, res) => {
    const index = findListIndex(req.params.id);

    if (index === -1) {
        return sendError(res, 404, "List not found");
    }

    const { author, text } = req.body ?? {};

    if (
        !isValidText(author, MAX_COMMENT_AUTHOR) ||
        !isValidText(text, MAX_COMMENT_LENGTH)
    ) {
        return sendError(
            res,
            400,
            "Author must be 1–50 characters and comment must be 1–1000 characters"
        );
    }

    const newComment = {
        id: randomUUID(),
        author: author.trim(),
        text: text.trim(),
        createdAt: new Date().toISOString()
    };

    const list = lists[index];

    const updatedList = {
        ...list,
        comments: [...list.comments, newComment]
    };

    try {
        updateList(index, updatedList);
        res.status(201).json(newComment);

    } catch (error) {
        handleSaveError(res, error, "Failed to save comment");
    }
});


// ============================================================================
// COMMENTS - EDITING
// ============================================================================

app.patch("/api/lists/:listId/comments/:commentId", (req, res) => {
    const listIndex = findListIndex(req.params.listId);

    if (listIndex === -1) {
        return sendError(res, 404, "List not found");
    }

    const list = lists[listIndex];

    const commentIndex = list.comments.findIndex(
        comment => comment.id === req.params.commentId
    );

    if (commentIndex === -1) {
        return sendError(res, 404, "Comment not found");
    }

    const { text } = req.body ?? {};

    if (!isValidText(text, MAX_COMMENT_LENGTH)) {
        return sendError(res, 400, "Comment must be between 1 and 1000 characters");
    }

    const updatedComment = {
        ...list.comments[commentIndex],
        text: text.trim()
    };

    const updatedComments = [...list.comments];
    updatedComments[commentIndex] = updatedComment;

    const updatedList = {
        ...list,
        comments: updatedComments
    };

    try {
        updateList(listIndex, updatedList);
        res.json(updatedComment);

    } catch (error) {
        handleSaveError(res, error, "Failed to update comment");
    }
});


// ============================================================================
// RATINGS
// ============================================================================

app.post("/api/lists/:id/ratings", (req, res) => {
    const index = findListIndex(req.params.id);

    if (index === -1) {
        return sendError(res, 404, "List not found");
    }

    const rating = req.body?.rating;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return sendError(res, 400, "Rating must be an integer between 1 and 5");
    }

    const list = lists[index];

    const updatedList = {
        ...list,
        ratings: [...list.ratings, rating]
    };

    try {
        updateList(index, updatedList);

        res.status(201).json({
            message: "Rating submitted successfully",
            ratings: updatedList.ratings
        });

    } catch (error) {
        handleSaveError(res, error, "Failed to save rating");
    }
});


// ============================================================================
// LIST PRIVACY
// ============================================================================

app.patch("/api/lists/:id/privacy", (req, res) => {
    const index = findListIndex(req.params.id);

    if (index === -1) {
        return sendError(res, 404, "List not found");
    }

    const isPrivate = req.body?.private;

    if (typeof isPrivate !== "boolean") {
        return sendError(res, 400, "Private must be a boolean (true or false)");
    }

    const updatedList = {
        ...lists[index],
        private: isPrivate,
        modifiedAt: new Date().toISOString()
    };

    try {
        updateList(index, updatedList);
        res.json(updatedList);

    } catch (error) {
        handleSaveError(res, error, "Failed to update list privacy");
    }
});


// ============================================================================
// SERVER STARTUP
// ============================================================================

app.listen(PORT, () => {
    console.log(`Bird Explorer running at http://localhost:${PORT}`);
});