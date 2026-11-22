// ============================================================================
// HTTP HELPERS
// ============================================================================

function sendError(res, status, message) {
    return res.status(status).json({ error: message });
}

// Trim a string and cut it to maxLength characters (not bytes), so any
// language is handled. Returns null for non-strings.
function sanitizeText(value, maxLength) {
    if (typeof value !== "string") return null;
    return [...value.trim()].slice(0, maxLength).join("");
}

function handleSaveError(res, error, message) {
    console.error(message, error);
    return sendError(res, 500, message);
}

module.exports = { sendError, sanitizeText, handleSaveError };
