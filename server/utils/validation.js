// ============================================================================
// SHARED ACCOUNT VALIDATION
// Used by registration, password changes and admin password resets so the
// same rules are enforced everywhere.
// ============================================================================

const EMAIL_MAX_LENGTH = 254;
const NICKNAME_MAX_LENGTH = 20;
const PASSWORD_MIN_LENGTH = 8;
// bcrypt silently ignores anything after 72 bytes, so reject longer passwords.
const PASSWORD_MAX_BYTES = 72;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Nickname of the designated site administrator. Regular users cannot take it.
const ADMIN_NICKNAME = "admin";

function normalizeEmail(email) {
    return typeof email === "string" ? email.trim().toLowerCase() : "";
}

// Returns an error message, or null when the email is valid.
function validateEmail(email) {
    if (!email) return "Email is required";

    if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) {
        return "Please enter a valid email address (e.g. name@example.com)";
    }

    return null;
}

// Returns an error message, or null when the password is valid.
function validatePassword(password) {
    if (typeof password !== "string" || password.length === 0) {
        return "Password is required";
    }

    if (
        [...password].length < PASSWORD_MIN_LENGTH ||
        Buffer.byteLength(password, "utf8") > PASSWORD_MAX_BYTES
    ) {
        return `Password must be at least ${PASSWORD_MIN_LENGTH} characters and at most ${PASSWORD_MAX_BYTES} bytes`;
    }

    return null;
}

// Returns an error message, or null when the nickname is valid.
function validateNickname(nickname) {
    const length = [...nickname].length;

    if (length < 1 || length > NICKNAME_MAX_LENGTH) {
        return `Nickname must be between 1 and ${NICKNAME_MAX_LENGTH} characters`;
    }

    if (nickname.toLowerCase() === ADMIN_NICKNAME) {
        return `The nickname "${ADMIN_NICKNAME}" is reserved`;
    }

    return null;
}

// Hide most of an email so admins can tell accounts apart without seeing PII.
// "jane.doe@example.com" -> "j***@example.com"
function maskEmail(email) {
    const [local, domain] = email.split("@");
    return `${local.slice(0, 1)}***@${domain}`;
}

module.exports = {
    ADMIN_NICKNAME,
    NICKNAME_MAX_LENGTH,
    normalizeEmail,
    validateEmail,
    validatePassword,
    validateNickname,
    maskEmail
};
