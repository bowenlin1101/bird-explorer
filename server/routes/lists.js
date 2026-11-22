// ============================================================================
// LIST & REVIEW ROUTES (/api/lists) - logged-in users only
// Ownership is checked on the server for every change, so a crafted request
// cannot view or modify another user's private list.
// ============================================================================

const express = require("express");
const { randomUUID } = require("crypto");
const db = require("../db/database");
const authenticateToken = require("../middleware/authenticateToken");
const { LIMITS } = require("../config");
const { sendError, sanitizeText, handleSaveError } = require("../utils/http");
const { isValidBirdIdArray, getListBirds } = require("../services/birdStore");
const {
    lists,
    saveLists,
    updateList,
    isListNameTaken,
    getNextListId,
    getAverageRating,
    toReviewView,
    withListInfo,
    validateBirdCount,
    getListIndex
} = require("../services/listStore");

const router = express.Router();

// Every list route requires a valid JWT.
router.use(authenticateToken);

// ============================================================================
// LISTS - RETRIEVAL
// ============================================================================

router.get("/", (req, res) => {
    // The user's own lists plus everyone else's public lists.
    const visibleLists = lists
        .filter(list => !list.private || list.ownerId === req.user.sub)
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
        .map(list => withListInfo(list, req.user.sub));

    res.json(visibleLists);
});

router.get("/:id", (req, res) => {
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

router.post("/", (req, res) => {
    const {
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

router.patch("/:id", (req, res) => {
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

router.delete("/:id", (req, res) => {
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

router.post("/:id/reviews", (req, res) => {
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
router.delete("/:id/reviews/:reviewId", (req, res) => {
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


module.exports = router;
