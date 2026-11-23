import { useState } from "react";
import { apiRequest } from "../api";
import { useTimedMessage } from "../useTimedMessage";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../limits";

// Lets a logged-in user change their password. The server verifies the
// current password before saving the new one.
function ChangePasswordModal({ onClose }) {
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useTimedMessage();

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");
        setMessage("");

        if (newPassword !== confirmPassword) {
            setError("The new password and confirmation do not match.");
            return;
        }

        if (!window.confirm("Change your password?")) return;

        setSaving(true);

        try {
            const result = await apiRequest("/auth/password", {
                method: "POST",
                body: { currentPassword, newPassword }
            });

            setMessage(result.message);
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div
            className="auth-modal-backdrop"
            onClick={event => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="password-modal-title">
                <button className="auth-modal-close" type="button" onClick={onClose} aria-label="Close">
                    &times;
                </button>

                <h2 id="password-modal-title">Change password</h2>

                <form onSubmit={handleSubmit}>
                    <label>
                        Current password
                        <input
                            type="password"
                            value={currentPassword}
                            onChange={event => setCurrentPassword(event.target.value)}
                            autoComplete="current-password"
                            maxLength={PASSWORD_MAX_LENGTH}
                            required
                        />
                    </label>

                    <label>
                        New password ({PASSWORD_MIN_LENGTH}+ characters)
                        <input
                            type="password"
                            value={newPassword}
                            onChange={event => setNewPassword(event.target.value)}
                            autoComplete="new-password"
                            minLength={PASSWORD_MIN_LENGTH}
                            maxLength={PASSWORD_MAX_LENGTH}
                            required
                        />
                    </label>

                    <label>
                        Confirm new password
                        <input
                            type="password"
                            value={confirmPassword}
                            onChange={event => setConfirmPassword(event.target.value)}
                            autoComplete="new-password"
                            maxLength={PASSWORD_MAX_LENGTH}
                            required
                        />
                    </label>

                    {error && <p className="form-error" role="alert">{error}</p>}
                    {message && <p className="form-success" role="status">{message}</p>}

                    <button type="submit" disabled={saving}>
                        {saving ? "Saving..." : "Change password"}
                    </button>
                </form>
            </section>
        </div>
    );
}

export default ChangePasswordModal;
