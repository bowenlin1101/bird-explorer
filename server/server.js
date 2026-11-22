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
const oauthRoutes = require("./routes/oauth");
const db = require("./db/database");


const app = express();

// Operational settings come from server/.env (see .env.example).
const PORT = Number(process.env.PORT) || 8080;
// The built React app (client/dist, created with "npm run build").
const CLIENT_DIST_DIR = path.resolve(__dirname, process.env.CLIENT_DIST_DIR || "../client/dist");
const PAGE_SIZE = 20;
const PUBLIC_LIST_LIMIT = 10;

const LIMITS = {
    search: 100,
    listName: 20,
    description: 500,
    comment: 500,
    ratingMin: 1,
    ratingMax: 5,
    birdsPerList: 100,
    listsPerUser: 20
};

const IUCN_CODES = new Set([
    "LC", "NT", "VU", "EN", "CR", "EW", "EX", "DD", "NE"
]);

const DATA_DIR = path.join(__dirname, "data");
const LISTS_PATH = path.join(DATA_DIR, "lists.json");

const birds = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "avilist.json"), "utf8")
);

// Lists saved before reviews existed had separate "ratings" and "comments";
// they are replaced by a single "reviews" array.
let lists = JSON.parse(fs.readFileSync(LISTS_PATH, "utf8")).map(
    ({ ratings, comments, ...list }) => ({ ...list, reviews: list.reviews ?? [] })
);

// Search ignores case, whitespace and apostrophes ("annas hummingbird" finds
// "Anna's Hummingbird"). Straight and curly apostrophes are both removed.
function normalizeForSearch(value) {
    return String(value ?? "")
        .toLowerCase()
        .replace(/[\s'\u2018\u2019\u02BC`]/g, "");
}

// Normalized copies of searchable fields, computed once at startup.
const searchIndex = new Map(
    Object.entries(birds).map(([id, bird]) => [id, {
        name: normalizeForSearch(bird.English_name),
        scientific: normalizeForSearch(bird.Scientific_name),
        order: normalizeForSearch(bird.Order),
        family: normalizeForSearch(bird.Family),
        familyEnglish: normalizeForSearch(bird.Family_e),
        range: normalizeForSearch(bird.Range),
        locality: normalizeForSearch(bird.Locality)
    }])
);

const birdEntries = Object.entries(birds).sort(
    ([idA, a], [idB, b]) =>
        a.English_name.localeCompare(b.English_name) ||
        idA.localeCompare(idB)
);

app.use(express.static(CLIENT_DIST_DIR));
app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());

app.use("/api/auth/oauth", oauthRoutes);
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

// List names only need to be unique among the same user's lists.
function isListNameTaken(name, ownerId, excludeId = null) {
    return lists.some(list =>
        list.ownerId === ownerId &&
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
    const { reviews } = list;
    if (reviews.length === 0) return null;

    const total = reviews.reduce((sum, review) => sum + review.rating, 0);
    return Math.round((total / reviews.length) * 10) / 10;
}

// Public summary of a list: no owner ID, reviews or other private data.
function toPublicSummary(list) {
    return {
        id: list.id,
        name: list.name,
        nickname: getCreatorNickname(list),
        birdCount: list.birdIds.length,
        averageRating: getAverageRating(list),
        ratingCount: list.reviews.length,
        modifiedAt: list.modifiedAt
    };
}

// A review as shown to a viewer: no user IDs, just whether it is theirs.
function toReviewView(review, viewerId) {
    const { userId, ...rest } = review;
    return { ...rest, isMine: viewerId !== undefined && userId === viewerId };
}

// Add the creator nickname, bird count and average rating to a list for
// authenticated views. Reviews are shown without user IDs.
function withListInfo(list, viewerId) {
    return {
        ...list,
        nickname: getCreatorNickname(list),
        birdCount: list.birdIds.length,
        averageRating: getAverageRating(list),
        ratingCount: list.reviews.length,
        reviews: list.reviews.map(review => toReviewView(review, viewerId))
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

    return { value: normalizeForSearch(text) };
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

// A list needs at least one bird and at most LIMITS.birdsPerList.
function validateBirdCount(count) {
    if (count === 0) {
        return "A list must contain at least one bird";
    }

    if (count > LIMITS.birdsPerList) {
        return `A list cannot contain more than ${LIMITS.birdsPerList} birds`;
    }

    return null;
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

    const normalizedOrder = normalizeForSearch(sanitizeText(order ?? "", LIMITS.search));
    const normalizedFamily = normalizeForSearch(sanitizeText(family ?? "", LIMITS.search));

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
    const filtered = birdEntries.filter(([id, bird]) => {
        const fields = searchIndex.get(id);

        if (filters.search &&
            !fields.name.includes(filters.search) &&
            !fields.scientific.includes(filters.search)) {
            return false;
        }

        if (filters.order && fields.order !== filters.order) {
            return false;
        }

        if (filters.family && fields.family !== filters.family && fields.familyEnglish !== filters.family) {
            return false;
        }

        if (filters.familySearch &&
            !fields.family.includes(filters.familySearch) &&
            !fields.familyEnglish.includes(filters.familySearch)) {
            return false;
        }

        if (filters.location &&
            !fields.range.includes(filters.location) &&
            !fields.locality.includes(filters.location)) {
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
        reviews: list.reviews.map(review => toReviewView(review)),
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
    // The user's own lists plus everyone else's public lists.
    const visibleLists = lists
        .filter(list => !list.private || list.ownerId === req.user.sub)
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
        .map(list => withListInfo(list, req.user.sub));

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
        ...withListInfo(list, req.user.sub),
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

    if (isListNameTaken(trimmedName, req.user.sub)) {
        return sendError(res, 409, `You already have a list named "${trimmedName}". Choose a different name.`);
    }

    const ownedCount = lists.filter(list => list.ownerId === req.user.sub).length;

    if (ownedCount >= LIMITS.listsPerUser) {
        return sendError(
            res,
            400,
            `You can have at most ${LIMITS.listsPerUser} lists. Delete a list before creating a new one.`
        );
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
    const birdCountError = validateBirdCount(uniqueBirdIds.length);

    if (birdCountError) {
        return sendError(res, 400, birdCountError);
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
        reviews: []
    };

    try {
        saveLists([...lists, newList]);
        res.status(201).json(withListInfo(newList, req.user.sub));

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
    const {
        name,
        description,
        private: isPrivate,
        addBirdIds = [],
        removeBirdIds = []
    } = req.body ?? {};

    // Fields that are not supplied keep their current values.
    let updatedName = list.name;

    if (name !== undefined) {
        updatedName = sanitizeText(name, LIMITS.listName);

        if (!updatedName) {
            return sendError(res, 400, "List name cannot be empty");
        }

        if (isListNameTaken(updatedName, req.user.sub, list.id)) {
            return sendError(res, 409, `You already have a list named "${updatedName}". Choose a different name.`);
        }
    }

    let updatedDescription = list.description;

    if (description !== undefined) {
        updatedDescription = sanitizeText(description, LIMITS.description);

        if (updatedDescription === null) {
            return sendError(res, 400, "Description must be a string");
        }
    }

    if (isPrivate !== undefined && typeof isPrivate !== "boolean") {
        return sendError(res, 400, "Private must be true or false");
    }

    // Validate bird IDs, so birds that are not in the database cannot be added.
    if (!isValidBirdIdArray(addBirdIds) || !isValidBirdIdArray(removeBirdIds)) {
        return sendError(res, 400, "Bird IDs must refer to birds in the database");
    }

    const updatedBirdIds = new Set([
        ...list.birdIds,
        ...addBirdIds.map(id => id.toUpperCase())
    ]);

    for (const id of removeBirdIds) {
        updatedBirdIds.delete(id.toUpperCase());
    }

    const birdCountError = validateBirdCount(updatedBirdIds.size);

    if (birdCountError) {
        return sendError(
            res,
            400,
            updatedBirdIds.size === 0
                ? `${birdCountError}. Delete the list instead if you no longer need it.`
                : birdCountError
        );
    }

    const updatedList = {
        ...list,
        name: updatedName,
        description: updatedDescription,
        private: isPrivate ?? list.private,
        birdIds: [...updatedBirdIds],
        modifiedAt: new Date().toISOString()
    };

    try {
        updateList(index, updatedList);
        res.json({ ...withListInfo(updatedList, req.user.sub), birds: getListBirds(updatedList) });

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
// REVIEWS
// A review has a required rating (1-5) and an optional comment. Each user has
// at most one review per list; posting again replaces it.
// ============================================================================

app.post("/api/lists/:id/reviews", authenticateToken, (req, res) => {
    const index = getListIndex(req, res);
    if (index === -1) return;

    const list = lists[index];

    // Only public lists can be reviewed, even by their owner.
    if (list.private) {
        return sendError(res, 403, "Reviews can only be added to public lists");
    }

    const { rating, comment = "" } = req.body ?? {};

    if (!Number.isInteger(rating) || rating < LIMITS.ratingMin || rating > LIMITS.ratingMax) {
        return sendError(
            res,
            400,
            `Rating is required and must be a whole number from ${LIMITS.ratingMin} to ${LIMITS.ratingMax}`
        );
    }

    const text = sanitizeText(comment, LIMITS.comment);

    if (text === null) {
        return sendError(res, 400, "Comment must be text");
    }

    const user = db.prepare("SELECT id, nickname FROM users WHERE id = ?").get(req.user.sub);

    if (!user) {
        return sendError(res, 401, "User not found");
    }

    const review = {
        id: randomUUID(),
        userId: user.id,
        nickname: user.nickname,
        rating,
        comment: text,
        createdAt: new Date().toISOString()
    };

    const replaced = list.reviews.some(item => item.userId === user.id);

    const updatedList = {
        ...list,
        reviews: [...list.reviews.filter(item => item.userId !== user.id), review]
    };

    try {
        updateList(index, updatedList);
        res.status(replaced ? 200 : 201).json({
            replaced,
            review: toReviewView(review, user.id),
            averageRating: getAverageRating(updatedList),
            ratingCount: updatedList.reviews.length
        });
    } catch (error) {
        handleSaveError(res, error, "Failed to save review");
    }
});

// The review's author or the list owner can delete a review.
app.delete("/api/lists/:id/reviews/:reviewId", authenticateToken, (req, res) => {
    const index = getListIndex(req, res);
    if (index === -1) return;

    const list = lists[index];

    if (list.private && list.ownerId !== req.user.sub) {
        return sendError(res, 403, "You do not have permission to access this list");
    }

    const review = list.reviews.find(item => item.id === req.params.reviewId);

    if (!review) {
        return sendError(res, 404, "Review not found");
    }

    if (review.userId !== req.user.sub && list.ownerId !== req.user.sub) {
        return sendError(res, 403, "You can only delete your own reviews or reviews on your lists");
    }

    try {
        updateList(index, {
            ...list,
            reviews: list.reviews.filter(item => item.id !== review.id)
        });
        res.status(204).end();
    } catch (error) {
        handleSaveError(res, error, "Failed to delete review");
    }
});

// ============================================================================
// API ERROR HANDLING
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