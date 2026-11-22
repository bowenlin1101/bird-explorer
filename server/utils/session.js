// ============================================================================
// JWT SESSION COOKIE
// One place that signs the JWT and sets/clears the cookie, used by local
// login, registration and third-party (OAuth) login.
// ============================================================================

const jwt = require("jsonwebtoken");

const COOKIE_NAME = "token";
const SESSION_HOURS = 1;

const cookieOptions = {
    httpOnly: true, // not readable from JavaScript, which protects against XSS theft
    secure: process.env.NODE_ENV === "production",
    // "lax" (not "strict") so the cookie is sent when the OAuth provider
    // redirects back to the site; it still blocks cross-site POST requests.
    sameSite: "lax"
};

// Fields of a user that are safe to send to the client.
function publicUser(user) {
    return {
        id: user.id,
        email: user.email,
        nickname: user.nickname,
        role: user.role,
        hasPassword: Boolean(user.passwordHash)
    };
}

function issueSession(res, user) {
    const token = jwt.sign(
        { sub: user.id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: `${SESSION_HOURS}h` }
    );

    res.cookie(COOKIE_NAME, token, {
        ...cookieOptions,
        maxAge: SESSION_HOURS * 60 * 60 * 1000
    });
}

function clearSession(res) {
    res.clearCookie(COOKIE_NAME, cookieOptions);
}

module.exports = { COOKIE_NAME, publicUser, issueSession, clearSession };
