import { useState } from "react";

function AuthPanel({ onAuthenticated, onClose }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "register") {
        const registerResponse = await fetch("/api/auth/register", {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ email, nickname, password })
        });

        const registerResult = await registerResponse.json();

        if (!registerResponse.ok) {
          throw new Error(registerResult.error || "Registration failed");
        }
      }

        const loginResponse = await fetch("/api/auth/login", {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email,
                password
            })
        });

      const loginResult = await loginResponse.json();

      if (!loginResponse.ok) {
        throw new Error(loginResult.error || "Login failed");
      }

      onAuthenticated(loginResult.user);
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
        className="auth-modal-backdrop"
        onClick={event => {
            if (event.target === event.currentTarget) {
                onClose();
            }
        }}
    >
        <section
            className="auth-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
        >
            <button
                className="auth-modal-close"
                type="button"
                onClick={onClose}
                aria-label="Close login modal"
            >
                &times;
            </button>

            <h2 id="auth-modal-title">
                {mode === "login" ? "Log in" : "Create an account"}
            </h2>

            <form onSubmit={handleSubmit}>
                <label>
                    Email
                    <input
                        type="email"
                        value={email}
                        onChange={event => setEmail(event.target.value)}
                        required
                    />
                </label>

                {mode === "register" && (
                    <label>
                        Nickname
                        <input
                            value={nickname}
                            onChange={event => setNickname(event.target.value)}
                            required
                        />
                    </label>
                )}

                <label>
                    Password
                    <input
                        type="password"
                        value={password}
                        onChange={event => setPassword(event.target.value)}
                        required
                    />
                </label>

                {error && <p role="alert">{error}</p>}

                <button type="submit" disabled={loading}>
                    {loading
                        ? "Please wait..."
                        : mode === "login"
                            ? "Log in"
                            : "Register"}
                </button>
            </form>

            <button
                type="button"
                onClick={() => {
                    setMode(mode === "login" ? "register" : "login");
                    setError("");
                }}
            >
                {mode === "login"
                    ? "Need an account? Register"
                    : "Already have an account? Log in"}
            </button>
        </section>
    </div>
  );
}

export default AuthPanel;