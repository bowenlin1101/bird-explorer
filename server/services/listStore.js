// ============================================================================
// LIST DATA
// Lists are stored in server/data/lists.json and kept in memory. This module
// owns reading/writing them and building the views sent to clients.
// ============================================================================

const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const db = require("../db/database");
const { DATA_DIR, LIMITS } = require("../config");
const { sendError } = require("../utils/http");

const LISTS_PATH = path.join(DATA_DIR, "lists.json");

// Lists saved before reviews existed had separate "ratings" and "comments";
// they are replaced by a single "reviews" array.
const lists = JSON.parse(fs.readFileSync(LISTS_PATH, "utf8")).map(
    ({ ratings, comments, ...list }) => ({ ...list, reviews: list.reviews ?? [] })
);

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
        // Update in place so every module holding "lists" sees the change.
        lists.splice(0, lists.length, ...updatedLists);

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

module.exports = {
    lists,
    saveLists,
    updateList,
    parseListId,
    isListNameTaken,
    getNextListId,
    getAverageRating,
    toPublicSummary,
    toReviewView,
    withListInfo,
    validateBirdCount,
    getListIndex
};
