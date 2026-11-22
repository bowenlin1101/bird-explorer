// ============================================================================
// THIRD-PARTY LOGIN (/api/auth/oauth) - OAuth 2.0 authorization code flow
// Provider endpoints come from server/.env (the Beeceptor mock OAuth server
// by default), so switching providers needs no code changes.
//
//   1. GET /login     -> redirect to the provider's login page with a random
//                        "state" that is also stored in a cookie.
//   2. GET /callback  -> provider redirects back with ?code&state. We check
//                        the state, exchange the code for an access token,
//                        fetch the user's profile and start a JWT session.
// ============================================================================

const express = require("express");
const { randomBytes } = require("crypto");
const db = require("../db/database");
const { issueSession } = require("../utils/session");
const { normalizeEmail, validateEmail, validateNickname, NICKNAME_MAX_LENGTH } = require("../utils/validation");

const router = express.Router();

const STATE_COOKIE = "oauth_state";
const STATE_MAX_AGE_MS = 10 * 60 * 1000;
const FALLBACK_NICKNAME = "Birder";

function getConfig() {
    return {
        authorizeUrl: process.env.OAUTH_AUTHORIZE_URL,
        tokenUrl: process.env.OAUTH_TOKEN_URL,
        userInfoUrl: process.env.OAUTH_USERINFO_URL,
        clientId: process.env.OAUTH_CLIENT_ID,
        clientSecret: process.env.OAUTH_CLIENT_SECRET,
        redirectUri: process.env.OAUTH_REDIRECT_URI,
        // Where the browser goes after login: the front-end's address.
        clientUrl: process.env.CLIENT_URL || "/"
    };
}

// Send the browser back to the front-end, with an error message on failure.
function redirectToClient(res, error) {
    const { clientUrl } = getConfig();
    const query = error ? `?loginError=${encodeURIComponent(error)}` : "?login=oauth";
    res.redirect(`${clientUrl}${query}`);
}

// Find the account for this email, or create one without a password.
function findOrCreateUser(email, name) {
    const existing = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (existing) return existing;

    const candidate = [...(typeof name === "string" ? name.trim() : "")]
        .slice(0, NICKNAME_MAX_LENGTH)
        .join("");
    const nickname = validateNickname(candidate) ? FALLBACK_NICKNAME : candidate;

    const result = db.prepare(`
        INSERT INTO users (email, nickname, passwordHash)
        VALUES (?, ?, NULL)
    `).run(email, nickname);

    return db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid);
}

// GET /api/auth/oauth/login - start the third-party login.
router.get("/login", (req, res) => {
    const config = getConfig();

    if (!config.authorizeUrl || !config.clientId || !config.redirectUri) {
        return redirectToClient(res, "Third-party login is not configured on this server");
    }

    const state = randomBytes(16).toString("hex");

    res.cookie(STATE_COOKIE, state, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: STATE_MAX_AGE_MS
    });

    const params = new URLSearchParams({
        response_type: "code",
        client_id: config.clientId,
        redirect_uri: config.redirectUri,
        scope: "openid email profile",
        state
    });

    res.redirect(`${config.authorizeUrl}?${params}`);
});

// GET /api/auth/oauth/callback - the provider redirects here after login.
router.get("/callback", async (req, res) => {
    const config = getConfig();
    const { code, state, error } = req.query;
    const expectedState = req.cookies[STATE_COOKIE];

    res.clearCookie(STATE_COOKIE);

    // Any failed check leaves the user logged out.
    if (error) {
        return redirectToClient(res, `Third-party login failed: ${String(error).slice(0, 100)}`);
    }

    if (typeof state !== "string" || !expectedState || state !== expectedState) {
        return redirectToClient(res, "Third-party login failed: the login request could not be verified. Please try again.");
    }

    if (typeof code !== "string" || !code) {
        return redirectToClient(res, "Third-party login failed: no authorization code was received");
    }

    try {
        const tokenResponse = await fetch(config.tokenUrl, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                grant_type: "authorization_code",
                code,
                redirect_uri: config.redirectUri,
                client_id: config.clientId,
                client_secret: config.clientSecret ?? ""
            })
        });

        const tokens = await tokenResponse.json().catch(() => ({}));

        if (!tokenResponse.ok || typeof tokens.access_token !== "string") {
            return redirectToClient(res, "Third-party login failed: the provider did not accept the login");
        }

        const profileResponse = await fetch(config.userInfoUrl, {
            headers: { Authorization: `Bearer ${tokens.access_token}` }
        });

        const profile = await profileResponse.json().catch(() => ({}));
        const email = normalizeEmail(profile.email);

        if (!profileResponse.ok || validateEmail(email) || profile.email_verified === false) {
            return redirectToClient(res, "Third-party login failed: the provider did not return a verified email address");
        }

        const user = findOrCreateUser(email, profile.name);

        issueSession(res, user);
        redirectToClient(res);

    } catch (err) {
        console.error("OAuth login failed:", err);
        redirectToClient(res, "Third-party login failed: could not reach the login provider. Please try again later.");
    }
});

module.exports = router;
