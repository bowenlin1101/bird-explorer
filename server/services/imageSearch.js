// ============================================================================
// WEBTECH IMAGE SEARCH
// Finds up to IMAGE_LIMIT images of a bird from the course image API
// (IMAGE_API_URL in server/.env). The API indexes folders whose names are
// keywords; for the bird-525 data set a folder name is the species name,
// e.g. "AMERICAN ROBIN".
// ============================================================================

const { IMAGE_API_URL, IMAGE_LIMIT, IMAGE_API_TIMEOUT_MS, IMAGE_CACHE_MS } = require("../config");

// Results per bird, so repeated views don't call the API again.
const cache = new Map();

// Keywords for a species name: lower case, apostrophes removed ("Anna's" ->
// "annas"), and optionally hyphens split into separate words.
function toKeywords(name, splitHyphens) {
    let text = name.toLowerCase().replace(/['‘’ʼ`]/g, "");
    if (splitHyphens) text = text.replace(/-/g, " ");
    return text.split(/\s+/).filter(Boolean);
}

// Folder or name reduced to letters and digits, for exact comparison.
function compactKey(text) {
    return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Only allow normal web links in <img src>.
function isWebUrl(value) {
    try {
        const { protocol } = new URL(value);
        return protocol === "http:" || protocol === "https:";
    } catch {
        return false;
    }
}

async function searchFolders(keywords) {
    const params = new URLSearchParams({ q: keywords.join(" "), match: "all" });
    const response = await fetch(`${IMAGE_API_URL}/search?${params}`, {
        signal: AbortSignal.timeout(IMAGE_API_TIMEOUT_MS)
    });

    if (!response.ok) {
        throw new Error(`Image API responded with HTTP ${response.status}`);
    }

    const data = await response.json();
    return Array.isArray(data.results) ? data.results : [];
}

// Pick the folder for this species: its words must match the name exactly
// (match=all guarantees every keyword is present, so the same word count
// means no extra words), which avoids showing a different species.
function findSpeciesFolder(results, keywords, englishName) {
    const nameKey = compactKey(englishName);

    return results.find(result => {
        if (typeof result.folder !== "string" || !Array.isArray(result.images)) return false;

        const folderWords = result.folder.trim().split(/\s+/);
        return compactKey(result.folder) === nameKey || folderWords.length === keywords.length;
    });
}

// Returns { images: [{ url, fileName }] } with up to IMAGE_LIMIT images
// (empty when the species is not in the image collection). Throws when the
// image API cannot be reached.
async function findBirdImages(birdId, englishName) {
    const cached = cache.get(birdId);
    if (cached && cached.expires > Date.now()) return cached.value;

    if (!IMAGE_API_URL) {
        throw new Error("IMAGE_API_URL is not set in server/.env");
    }

    let folder = null;

    // Try the name as written, then with hyphens split into words.
    for (const splitHyphens of [false, true]) {
        const keywords = toKeywords(englishName, splitHyphens);
        if (keywords.length === 0) break;

        folder = findSpeciesFolder(await searchFolders(keywords), keywords, englishName);
        if (folder || !englishName.includes("-")) break;
    }

    const images = (folder?.images ?? [])
        .filter(image => isWebUrl(image?.url))
        .slice(0, IMAGE_LIMIT)
        .map(image => ({ url: image.url, fileName: String(image.fileName ?? "") }));

    const value = { images };
    cache.set(birdId, { value, expires: Date.now() + IMAGE_CACHE_MS });
    return value;
}

module.exports = { findBirdImages };
