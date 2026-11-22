// ============================================================================
// BIRD DATA
// Loads the bird database once and provides lookup and search helpers.
// ============================================================================

const fs = require("fs");
const path = require("path");
const { DATA_DIR, LIMITS, SEARCH_MIN_LENGTH } = require("../config");
const { sanitizeText } = require("../utils/http");

const birds = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "avilist.json"), "utf8")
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

function isValidBirdId(id) {
    return typeof id === "string" &&
        /^(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{16})$/.test(id) &&
        Object.hasOwn(birds, id.toUpperCase());
}

function isValidBirdIdArray(ids) {
    return Array.isArray(ids) && ids.every(isValidBirdId);
}

function getListBirds(list) {
    return list.birdIds
        .filter(isValidBirdId)
        .map(id => ({ id: id.toUpperCase(), ...birds[id.toUpperCase()] }));
}

// Missing or empty search parameters mean no filter.
function parseSearch(value, name) {
    if (value === undefined) return { value: "" };

    if (typeof value !== "string") {
        return { error: `${name} must be a string` };
    }

    const text = sanitizeText(value, LIMITS.search);

    if (text.length > 0 && text.length < SEARCH_MIN_LENGTH) {
        return { error: `${name} must contain at least ${SEARCH_MIN_LENGTH} characters` };
    }

    return { value: normalizeForSearch(text) };
}

module.exports = {
    birds,
    birdEntries,
    searchIndex,
    normalizeForSearch,
    isValidBirdId,
    isValidBirdIdArray,
    getListBirds,
    parseSearch
};
