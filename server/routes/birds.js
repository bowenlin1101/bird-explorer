// ============================================================================
// BIRD ROUTES (/api) - open to everyone
// ============================================================================

const express = require("express");
const { PAGE_SIZE, LIMITS, IUCN_CODES } = require("../config");
const { sendError, sanitizeText } = require("../utils/http");
const { findBirdImages } = require("../services/imageSearch");
const { birds, birdEntries, searchIndex, normalizeForSearch, isValidBirdId, parseSearch } = require("../services/birdStore");

const router = express.Router();

// ============================================================================
// BIRD SEARCH & PAGINATION
// ============================================================================

router.get("/birds", (req, res) => {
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

router.get("/birds/:id", (req, res) => {
    const id = req.params.id.toUpperCase();

    if (!isValidBirdId(id)) {
        return sendError(res, 404, "Bird not found or invalid bird ID");
    }

    res.json({ id, ...birds[id] });
});

// Up to 5 images of the bird from the Webtech image API.
router.get("/birds/:id/images", async (req, res) => {
    const id = req.params.id.toUpperCase();

    if (!isValidBirdId(id)) {
        return sendError(res, 404, "Bird not found or invalid bird ID");
    }

    try {
        res.json(await findBirdImages(id, birds[id].English_name));
    } catch (error) {
        console.error("Image search failed:", error.message);
        sendError(res, 502, "The image service is unavailable right now. Please try again later.");
    }
});


// ============================================================================
// ORDERS & FAMILIES
// ============================================================================

router.get("/orders", (req, res) => {
    const orders = [...new Set(
        Object.values(birds).map(bird => bird.Order)
    )].sort();

    res.json(orders);
});

router.get("/orders/:order/families", (req, res) => {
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



module.exports = router;
