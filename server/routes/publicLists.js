// ============================================================================
// PUBLIC LIST ROUTES (/api/open/lists) - no authentication required
// ============================================================================

const express = require("express");
const { PUBLIC_LIST_LIMIT } = require("../config");
const { sendError } = require("../utils/http");
const { getListBirds } = require("../services/birdStore");
const { lists, parseListId, toPublicSummary, toReviewView } = require("../services/listStore");

const router = express.Router();

// ============================================================================
// PUBLIC LISTS (no authentication required)
// ============================================================================

// Up to 10 public lists, most recently modified first.
router.get("/", (req, res) => {
    const publicLists = lists
        .filter(list => !list.private)
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
        .slice(0, PUBLIC_LIST_LIMIT)
        .map(toPublicSummary);

    res.json(publicLists);
});

// Details of one public list. A list that was deleted or made private after
// the summary was loaded returns 404 so the client can refresh gracefully.
router.get("/:id", (req, res) => {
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
        createdAt: list.createdAt,
        private: false,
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



module.exports = router;
