// ============================================================================
// CONFIGURATION
// Operational settings come from server/.env (see .env.example); limits and
// constants that are part of the application rules are defined here once.
// ============================================================================

const path = require("path");

module.exports = {
    PORT: Number(process.env.PORT) || 8080,
    // The built React app (client/dist, created with "npm run build").
    CLIENT_DIST_DIR: path.resolve(__dirname, process.env.CLIENT_DIST_DIR || "../client/dist"),
    DATA_DIR: path.join(__dirname, "data"),

    PAGE_SIZE: 20,
    PUBLIC_LIST_LIMIT: 10,
    SEARCH_MIN_LENGTH: 4,

    // Webtech image search API (see .env.example).
    IMAGE_API_URL: (process.env.IMAGE_API_URL || "").replace(/\/+$/, ""),
    IMAGE_LIMIT: 5,
    IMAGE_API_TIMEOUT_MS: 5000,
    IMAGE_CACHE_MS: 60 * 60 * 1000,
    IMAGE_MAX_BYTES: 10 * 1024 * 1024,

    LIMITS: {
        search: 100,
        listName: 20,
        description: 500,
        comment: 500,
        ratingMin: 1,
        ratingMax: 5,
        birdsPerList: 100,
        listsPerUser: 20
    },

    IUCN_CODES: new Set(["LC", "NT", "VU", "EN", "CR", "EW", "EX", "DD", "NE"])
};
