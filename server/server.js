// ============================================================================
// CONFIGURATION & DATA
// ============================================================================

require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const authRoutes = require("./routes/auth");
const authenticateToken = require("./middleware/authenticateToken");
const cookieParser = require("cookie-parser");
const adminRoutes = require("./routes/admin");
const db = require("./db/database");


const app = express();

const PORT = 8080;
const PAGE_SIZE = 20;
const PUBLIC_LIST_LIMIT = 10;

const LIMITS = {
    search: 100,
    listName: 20,
    description: 500,
    comment: 500,
    author: 50,
    birdsPerList: 100
};

const IUCN_CODES = new Set([
    "LC", "NT", "VU", "EN", "CR", "EW", "EX", "DD", "NE"
]);

const DATA_DIR = path.join(__dirname, "data");
const LISTS_PATH = path.join(DATA_DIR, "lists.json");

const birds = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "avilist.json"), "utf8")
);

let lists = JSON.parse(fs.readFileSync(LISTS_PATH, "utf8"));

const birdEntries = Object.entries(birds).sort(
    ([idA, a], [idB, b]) =>
        a.English_name.localeCompare(b.English_name) ||
        idA.localeCompare(idB)
);

app.use(express.static(path.join(__dirname, "../client")));
app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);

// ============================================================================
// VALIDATION & UTILITIES
// ============================================================================

function sendError(res, status, message) {
    return res.status(status).json({ error: message });
}

function sanitizeText(value, maxLength) {
    if (typeof value !== "string") return null;
    return [...value.trim()].slice(0, maxLength).join("");
}

function isValidBirdId(id) {
    return typeof id === "string" &&
        /^(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{16})$/.test(id) &&
        Object.hasOwn(birds, id.toUpperCase());
}

function isValidBirdIdArray(ids) {
    return Array.isArray(ids) && ids.every(isValidBirdId);
}

function parseListId(value) {
    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
        return null;
    }

    const id = Number(value);
    return Number.isSafeInteger(id) ? id : null;
}

function isListNameTaken(name, excludeId = null) {
    return lists.some(list =>
        list.id !== excludeId &&
        list.name.toLowerCase() === name.toLowerCase()
    );
}

function getNextListId() {
    return lists.reduce((max, list) => Math.max(max, list.id), 0) + 1;
}

function getListBirds(list) {
    return list.birdIds
        .filter(isValidBirdId)
        .map(id => ({ id: id.toUpperCase(), ...birds[id.toUpperCase()] }));
}

// Creator nickname is looked up from the users table so a list never exposes
// its owner's email or account details.
const nicknameQuery = db.prepare("SELECT nickname FROM users WHERE id = ?");

function getCreatorNickname(list) {
    return nicknameQuery.get(list.ownerId)?.nickname ?? "Unknown user";
}

function getAverageRating(list) {
    const ratings = list.ratings ?? [];
    if (ratings.length === 0) return null;

    const total = ratings.reduce((sum, item) => sum + item.rating, 0);
    return Math.round((total / ratings.length) * 10) / 10;
}

// Public summary of a list: no owner ID, comments or other private data.
function toPublicSummary(list) {
    return {
        id: list.id,
        name: list.name,
        nickname: getCreatorNickname(list),
        birdCount: list.birdIds.length,
        averageRating: getAverageRating(list),
        ratingCount: (list.ratings ?? []).length,
        modifiedAt: list.modifiedAt
    };
}

// Missing or empty search parameters mean no filter.
function parseSearch(value, name) {
    if (value === undefined) return { value: "" };

    if (typeof value !== "string") {
        return { error: `${name} must be a string` };
    }

    const text = sanitizeText(value, LIMITS.search);

    if (text.length > 0 && text.length < 4) {
        return { error: `${name} must contain at least 4 characters` };
    }

    return { value: text.toLowerCase() };
}

// Save through a temporary file to avoid partially written JSON.
function saveLists(updatedLists) {
    const tempPath = `${LISTS_PATH}.${randomUUID()}.tmp`;

    try {
        fs.writeFileSync(
            tempPath,
            JSON.stringify(updatedLists, null, 2),
            "utf8"
        );

        fs.renameSync(tempPath, LISTS_PATH);
        lists = updatedLists;

    } finally {
        if (fs.existsSync(tempPath)) {
            fs.unlinkSync(tempPath);
        }
    }
}

function updateList(index, updatedList) {
    const updatedLists = [...lists];
    updatedLists[index] = updatedList;

    saveLists(updatedLists);
}

function handleSaveError(res, error, message) {
    console.error(message, error);
    return sendError(res, 500, message);
}

// Validate a list ID and retrieve its index.
function getListIndex(req, res, parameter = "id") {
    const id = parseListId(req.params[parameter]);

    if (id === null) {
        sendError(res, 400, "List ID must be a positive integer");
        return -1;
    }

    const index = lists.findIndex(list => list.id === id);

    if (index === -1) {
        sendError(res, 404, "List not found");
    }

    return index;
}


// ============================================================================
// BIRD SEARCH & PAGINATION
// ============================================================================

app.get("/api/birds", (req, res) => {
    const { search, order, family, familySearch, location, iucn } = req.query;

    // Validate text search parameters.
    const searches = {
        search: parseSearch(search, "Bird name search"),
        familySearch: parseSearch(familySearch, "Family search"),
        location: parseSearch(location, "Location search")
    };

    for (const result of Object.values(searches)) {
        if (result.error) {
            return sendError(res, 400, result.error);
        }
    }

    // Validate taxonomy filters.
    if (
        (order !== undefined && typeof order !== "string") ||
        (family !== undefined && typeof family !== "string")
    ) {
        return sendError(res, 400, "Order and family must be strings");
    }

    const normalizedOrder = sanitizeText(order ?? "", LIMITS.search).toLowerCase();
    const normalizedFamily = sanitizeText(family ?? "", LIMITS.search).toLowerCase();

    // Validate IUCN.
    if (iucn !== undefined && typeof iucn !== "string") {
        return sendError(res, 400, "IUCN code must be a string");
    }

    const normalizedIucn = (iucn ?? "").trim().toUpperCase();

    if (normalizedIucn && !IUCN_CODES.has(normalizedIucn)) {
        return sendError(res, 400, "Invalid IUCN code");
    }

    // Validate pagination.
    if (req.query.page !== undefined && typeof req.query.page !== "string") {
        return sendError(res, 400, "Page must be a positive integer");
    }

    const page = Number(req.query.page ?? 1);

    if (!Number.isSafeInteger(page) || page < 1) {
        return sendError(res, 400, "Page must be a positive integer");
    }

    const filters = {
        search: searches.search.value,
        familySearch: searches.familySearch.value,
        location: searches.location.value,
        order: normalizedOrder,
        family: normalizedFamily,
        iucn: normalizedIucn
    };

    // Reject birds that fail any active filter.
    const filtered = birdEntries.filter(([, bird]) => {
        if (filters.search &&
            !bird.English_name.toLowerCase().includes(filters.search) &&
            !bird.Scientific_name.toLowerCase().includes(filters.search)) {
            return false;
        }

        if (filters.order && bird.Order.toLowerCase() !== filters.order) {
            return false;
        }

        if (filters.family && bird.Family.toLowerCase() !== filters.family && bird.Family_e.toLowerCase() !== filters.family) {
            return false;
        }

        if (filters.familySearch &&
            !bird.Family.toLowerCase().includes(filters.familySearch) &&
            !bird.Family_e.toLowerCase().includes(filters.familySearch)) {
            return false;
        }

        if (filters.location &&
            !(bird.Range ?? "").toLowerCase().includes(filters.location) &&
            !(bird.Locality ?? "").toLowerCase().includes(filters.location)) {
            return false;
        }

        if (filters.iucn && bird.IUCN?.toUpperCase() !== filters.iucn) {
            return false;
        }

        return true;
    });

    // Paginate results.
    const total = filtered.length;
    const totalPages = Math.ceil(total / PAGE_SIZE);
    const firstBirdIndex = (page - 1) * PAGE_SIZE;

    res.json({
        data: Object.fromEntries(filtered.slice(firstBirdIndex, firstBirdIndex + PAGE_SIZE)),
        pagination: { page, pageSize: PAGE_SIZE, total, totalPages }
    });
});


// ============================================================================
// BIRD DETAILS
// ============================================================================

app.get("/api/birds/:id", (req, res) => {
    const id = req.params.id.toUpperCase();

    if (!isValidBirdId(id)) {
        return sendError(res, 404, "Bird not found or invalid bird ID");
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
    const order = sanitizeText(req.params.order, LIMITS.search).toLowerCase();

    if (!order) {
        return sendError(res, 400, "Order is required");
    }

    const language = req.query.language ?? "0";

    if (language !== "0" && language !== "1") {
        return sendError(res, 400, "Language must be 0 (Latin) or 1 (English)");
    }

    const matchingBirds = Object.values(birds).filter(
        bird => bird.Order.toLowerCase() === order
    );

    if (matchingBirds.length === 0) {
        return sendError(res, 404, "Order not found");
    }

    const field = language === "0" ? "Family" : "Family_e";

    const families = [...new Set(
        matchingBirds.map(bird => bird[field])
    )].sort();

    res.json(families);
});


// ============================================================================
// PUBLIC LISTS (no authentication required)
// ============================================================================

// Up to 10 public lists, most recently modified first.
app.get("/api/open/lists", (req, res) => {
    const publicLists = lists
        .filter(list => !list.private)
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
        .slice(0, PUBLIC_LIST_LIMIT)
        .map(toPublicSummary);

    res.json(publicLists);
});

// Details of one public list. A list that was deleted or made private after
// the summary was loaded returns 404 so the client can refresh gracefully.
app.get("/api/open/lists/:id", (req, res) => {
    const id = parseListId(req.params.id);

    if (id === null) {
        return sendError(res, 400, "List ID must be a positive integer");
    }

    const list = lists.find(item => item.id === id);

    if (!list || list.private) {
        return sendError(
            res,
            404,
            "This list is no longer available. It may have been deleted or made private."
        );
    }

    res.json({
        ...toPublicSummary(list),
        description: list.description,
        birds: getListBirds(list).map(bird => ({
            id: bird.id,
            English_name: bird.English_name,
            Scientific_name: bird.Scientific_name,
            Range: bird.Range,
            IUCN: bird.IUCN
        }))
    });
});


// ============================================================================
// LISTS - RETRIEVAL
// ============================================================================

app.get("/api/lists", authenticateToken, (req, res) => {
    const visibleLists = lists.filter(
        list => !list.private || list.ownerId === req.user.sub
    );

    res.json(visibleLists);
});

app.get("/api/lists/:id", authenticateToken, (req, res) => {
    const index = getListIndex(req, res);
    if (index === -1) return;

    const list = lists[index];

    if (list.private && list.ownerId !== req.user.sub) {
        return sendError(res, 403, "You do not have permission to view this list");
    }

    res.json({
        ...list,
        birds: getListBirds(list)
    });
});


// ============================================================================
// LISTS - CREATION
// ============================================================================

app.post("/api/lists", authenticateToken, (req, res) => {    const {
        name,
        description = "",
        birdIds = [],
        private: isPrivate = true
    } = req.body ?? {};

    // Validate and truncate list name.
    const trimmedName = sanitizeText(name, LIMITS.listName);

    if (!trimmedName) {
        return sendError(res, 400, "List name is required and must be text");
    }

    if (isListNameTaken(trimmedName)) {
        return sendError(res, 409, "A list with this name already exists");
    }

    // Validate and truncate description.
    const trimmedDescription = sanitizeText(description, LIMITS.description);

    if (trimmedDescription === null) {
        return sendError(res, 400, "Description must be a string");
    }

    if (typeof isPrivate !== "boolean") {
        return sendError(res, 400, "Private must be true or false");
    }

    if (!isValidBirdIdArray(birdIds)) {
        return sendError(res, 400, "birdIds must contain valid bird IDs");
    }

    const uniqueBirdIds = [...new Set(birdIds.map(id => id.toUpperCase()))];

    if (uniqueBirdIds.length > LIMITS.birdsPerList) {
        return sendError(res, 400, "A list cannot contain more than 100 birds");
    }

    const now = new Date().toISOString();

    const newList = {
        id: getNextListId(),
        ownerId: req.user.sub,
        name: trimmedName,
        description: trimmedDescription,
        createdAt: now,
        modifiedAt: now,
        private: isPrivate,
        birdIds: uniqueBirdIds,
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

app.patch("/api/lists/:id", authenticateToken, (req, res) => {
    const index = getListIndex(req, res);
    if (index === -1) return;

    const list = lists[index];
    if (list.ownerId !== req.user.sub) {
        return sendError(res, 403, "You do not have permission to update this list");
    }
    const { name, addBirdIds = [], removeBirdIds = [] } = req.body ?? {};

    let updatedName = list.name;

    // Update name if supplied.
    if (name !== undefined) {
        updatedName = sanitizeText(name, LIMITS.listName);

        if (!updatedName) {
            return sendError(res, 400, "List name cannot be empty");
        }

        if (isListNameTaken(updatedName, list.id)) {
            return sendError(res, 409, "A list with this name already exists");
        }
    }

    // Validate bird IDs.
    if (!isValidBirdIdArray(addBirdIds) || !isValidBirdIdArray(removeBirdIds)) {
        return sendError(res, 400, "Invalid bird IDs");
    }

    // Add birds.
    const updatedBirdIds = new Set([
        ...list.birdIds,
        ...addBirdIds.map(id => id.toUpperCase())
    ]);

    // Remove birds.
    for (const id of removeBirdIds) {
        updatedBirdIds.delete(id.toUpperCase());
    }

    if (updatedBirdIds.size > LIMITS.birdsPerList) {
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

app.delete("/api/lists/:id", authenticateToken, (req, res) => {
    const index = getListIndex(req, res);
    if (index === -1) return;

    if (lists[index].ownerId !== req.user.sub) {
        return sendError(res, 403, "You do not have permission to delete this list");
    }

    const id = lists[index].id;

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

app.post("/api/lists/:id/comments", authenticateToken, (req, res) => {
    const index = getListIndex(req, res);
    if (index === -1) return;

    const list = lists[index];

    // Only the owner can access a private list.
    if (list.private && String(list.ownerId) !== String(req.user.sub)) {
        return sendError(res, 403, "You do not have permission to comment on this list");
    }

    const text = sanitizeText(req.body?.text, LIMITS.comment);

    if (!text) {
        return sendError(res, 400, "Comment must be a non-empty string");
    }

    const user = db.prepare(`
        SELECT id, nickname
        FROM users
        WHERE id = ?
    `).get(req.user.sub);

    if (!user) {
        return sendError(res, 401, "User not found");
    }

    const newComment = {
        id: randomUUID(),
        userId: String(user.id),
        author: user.nickname,
        text,
        createdAt: new Date().toISOString()
    };

    const updatedList = {
        ...list,
        comments: [...(list.comments ?? []), newComment]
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

app.patch(
    "/api/lists/:listId/comments/:commentId",
    authenticateToken,
    (req, res) => {
        const listIndex = getListIndex(req, res, "listId");
        if (listIndex === -1) return;

        const list = lists[listIndex];

        if (list.private && String(list.ownerId) !== String(req.user.sub)) {
            return sendError(res, 403, "You do not have permission to access this list");
        }

        const comments = list.comments ?? [];
        const commentIndex = comments.findIndex(
            comment => comment.id === req.params.commentId
        );

        if (commentIndex === -1) {
            return sendError(res, 404, "Comment not found");
        }

        const comment = comments[commentIndex];

        if (String(comment.userId) !== String(req.user.sub)) {
            return sendError(res, 403, "You can only edit your own comments");
        }

        const text = sanitizeText(req.body?.text, LIMITS.comment);

        if (!text) {
            return sendError(res, 400, "Comment must be a non-empty string");
        }

        const updatedComments = [...comments];
        updatedComments[commentIndex] = {
            ...comment,
            text
        };

        try {
            updateList(listIndex, {
                ...list,
                comments: updatedComments
            });

            res.json(updatedComments[commentIndex]);
        } catch (error) {
            handleSaveError(res, error, "Failed to update comment");
        }
    }
);


// ============================================================================
// COMMENTS - DELETION
// ============================================================================

app.delete(
    "/api/lists/:listId/comments/:commentId",
    authenticateToken,
    (req, res) => {
        const listIndex = getListIndex(req, res, "listId");
        if (listIndex === -1) return;

        const list = lists[listIndex];

        if (list.private && String(list.ownerId) !== String(req.user.sub)) {
            return sendError(res, 403, "You do not have permission to access this list");
        }

        const comments = list.comments ?? [];
        const comment = comments.find(
            item => item.id === req.params.commentId
        );

        if (!comment) {
            return sendError(res, 404, "Comment not found");
        }

        const isCommentAuthor =
            String(comment.userId) === String(req.user.sub);

        const isListOwner =
            String(list.ownerId) === String(req.user.sub);

        if (!isCommentAuthor && !isListOwner) {
            return sendError(res, 403, "You cannot delete this comment");
        }

        try {
            updateList(listIndex, {
                ...list,
                comments: comments.filter(
                    item => item.id !== req.params.commentId
                )
            });

            res.status(204).end();
        } catch (error) {
            handleSaveError(res, error, "Failed to delete comment");
        }
    }
);


// ============================================================================
// RATINGS
// ============================================================================

app.post("/api/lists/:id/ratings", authenticateToken, (req, res) => {
    const index = getListIndex(req, res);
    if (index === -1) return;

    const list = lists[index];

    if (list.private && String(list.ownerId) !== String(req.user.sub)) {
        return sendError(res, 403, "You do not have permission to rate this list");
    }

    const rating = req.body?.rating;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return sendError(res, 400, "Rating must be an integer between 1 and 5");
    }

    const ratings = list.ratings ?? [];
    const userId = String(req.user.sub);

    // Replace this user's existing rating, or add a new one.
    const updatedRatings = [
        ...ratings.filter(item => String(item.userId) !== userId),
        {
            userId,
            rating
        }
    ];

    try {
        updateList(index, {
            ...list,
            ratings: updatedRatings
        });

        res.status(201).json({
            message: "Rating submitted successfully",
            ratings: updatedRatings
        });
    } catch (error) {
        handleSaveError(res, error, "Failed to save rating");
    }
});

// ============================================================================
// LIST PRIVACY
// ============================================================================

app.patch("/api/lists/:id/privacy", authenticateToken, (req, res) => {
    const index = getListIndex(req, res);
    if (index === -1) return;

    const list = lists[index];

    // Only the owner can change privacy.
    if (list.ownerId !== req.user.sub) {
        return sendError(
            res,
            403,
            "You do not have permission to change this list's privacy"
        );
    }

    const isPrivate = req.body?.private;

    if (typeof isPrivate !== "boolean") {
        return sendError(res, 400, "Private must be true or false");
    }

    const updatedList = {
        ...list,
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
// API ERROR HANDLING
// ============================================================================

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
    console.log(`Bird Explorer running at http://localhost:${PORT}`);
});