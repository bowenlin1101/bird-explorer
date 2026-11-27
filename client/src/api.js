// ============================================================================
// SHARED API CLIENT
// All requests to the back-end go through apiRequest so the base path, cookie
// handling and error parsing live in one place.
// ============================================================================

// Relative (no leading slash) so requests go to <app address>/api, which also
// works when the app is served under a sub-path like /lab4/.
export const API_BASE = "api";

// Sends a request and returns the parsed JSON body (or null for 204).
// Throws an Error whose message is the server's error text.
export async function apiRequest(path, { method = "GET", body, signal } = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
        method,
        credentials: "include",
        signal,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body)
    });

    if (response.status === 204) return null;

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || `Request failed (HTTP ${response.status})`);
    }

    return data;
}
