import { useState } from "react";
import { API_BASE, apiRequest } from "../api";
import {
    EMAIL_MAX_LENGTH,
    NICKNAME_MAX_LENGTH,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH
} from "../limits";

// Login / new account modal. Required fields and the email format are
// checked by the browser first, then again by the server.
function AuthPanel({ onAuthenticated, onClose }) {
    const [mode, setMode] = useState("login");
    const [email, setEmail] = useState("");
    const [nickname, setNickname] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const registering = mode === "register";

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            // Registering also logs the new user in.
            const result = registering
                ? await apiRequest("/auth/register", {
                    method: "POST",
                    body: { email, nickname, password }
                })
                : await apiRequest("/auth/login", {
                    method: "POST",
                    body: { email, password }
                });

            onAuthenticated(result.user);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <div
            className="auth-modal-backdrop"
            onClick={event => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
                <button className="auth-modal-close" type="button" onClick={onClose} aria-label="Close login modal">
                    &times;
                </button>

                <h2 id="auth-modal-title">{registering ? "Create an account" : "Log in"}</h2>

                <form onSubmit={handleSubmit}>
                    {registering && (
                        <label>
                            Nickname (shown on your public lists)
                            <input
                                value={nickname}
                                onChange={event => setNickname(event.target.value)}
                                maxLength={NICKNAME_MAX_LENGTH}
                                autoComplete="nickname"
                                required
                            />
                        </label>
                    )}

                    <label>
                        Email
                        <input
                            type="email"
                            value={email}
                            onChange={event => setEmail(event.target.value)}
                            maxLength={EMAIL_MAX_LENGTH}
                            autoComplete="email"
                            required
                        />
                    </label>

                    <label>
                        Password{registering && ` (${PASSWORD_MIN_LENGTH}+ characters)`}
                        <input
                            type="password"
                            value={password}
                            onChange={event => setPassword(event.target.value)}
                            minLength={registering ? PASSWORD_MIN_LENGTH : undefined}
                            maxLength={PASSWORD_MAX_LENGTH}
                            autoComplete={registering ? "new-password" : "current-password"}
                            required
                        />
                    </label>

                    {error && <p className="form-error" role="alert">{error}</p>}

                    <button type="submit" disabled={loading}>
                        {loading ? "Please wait..." : registering ? "Create account" : "Log in"}
                    </button>
                </form>

                <div className="auth-divider">or</div>

                {/* Full-page navigation: the server redirects to the provider's login page. */}
                <button
                    type="button"
                    className="oauth-button"
                    onClick={() => {
                        window.location.href = `${API_BASE}/auth/oauth/login`;
                    }}
                >
                    Log in with Beeceptor (OAuth)
                </button>

                <button
                    type="button"
                    className="auth-switch-button"
                    onClick={() => {
                        setMode(registering ? "login" : "register");
                        setError("");
                    }}
                >
                    {registering ? "Already have an account? Log in" : "Create new account"}
                </button>
            </section>
        </div>
    );
}

export default AuthPanel;
