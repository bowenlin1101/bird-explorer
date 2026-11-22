import { useEffect, useState } from "react";
import { apiRequest } from "../api";

// Must match the server's password rules (server/utils/validation.js).
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 72;

// Site maintenance panel: grant admin privilege and reset user passwords.
// Only rendered for admins; the server enforces the same check on every route.
function AdminPanel() {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [resetUserId, setResetUserId] = useState(null);
    const [newPassword, setNewPassword] = useState("");

    async function loadUsers() {
        try {
            setUsers(await apiRequest("/admin/users"));
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadUsers();
    }, []);

    // Run an admin action, then show the server's confirmation message.
    async function runAction(request) {
        setError("");
        setMessage("");

        try {
            const result = await request();
            setMessage(result.message);
            await loadUsers();
            return true;
        } catch (err) {
            setError(err.message);
            return false;
        }
    }

    function handleGrantAdmin(user) {
        if (!window.confirm(`Grant administrator privileges to ${user.nickname}?`)) {
            return;
        }

        runAction(() =>
            apiRequest(`/admin/users/${user.id}/role`, {
                method: "PATCH",
                body: { role: "admin" }
            })
        );
    }

    async function handleResetPassword(event, user) {
        event.preventDefault();

        if (!window.confirm(`Reset the password for ${user.nickname}?`)) {
            return;
        }

        const succeeded = await runAction(() =>
            apiRequest(`/admin/users/${user.id}/password`, {
                method: "POST",
                body: { password: newPassword }
            })
        );

        if (succeeded) {
            setResetUserId(null);
            setNewPassword("");
        }
    }

    if (loading) return <p>Loading users...</p>;

    return (
        <section className="admin-panel">
            <h1>Site Maintenance</h1>

            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p className="form-success" role="status">{message}</p>}

            <div className="admin-table-wrapper">
                <table className="admin-table">
                    <thead>
                        <tr>
                            <th>Nickname</th>
                            <th>Email</th>
                            <th>Role</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody>
                        {users.map(user => (
                            <tr key={user.id}>
                                <td>{user.nickname}</td>
                                <td>{user.email}</td>
                                <td>{user.role}</td>
                                <td className="admin-actions">
                                    {user.role !== "admin" && (
                                        <button type="button" onClick={() => handleGrantAdmin(user)}>
                                            Grant admin
                                        </button>
                                    )}

                                    {resetUserId === user.id ? (
                                        <form onSubmit={event => handleResetPassword(event, user)}>
                                            <input
                                                type="password"
                                                value={newPassword}
                                                onChange={event => setNewPassword(event.target.value)}
                                                minLength={PASSWORD_MIN_LENGTH}
                                                maxLength={PASSWORD_MAX_LENGTH}
                                                placeholder={`New password (${PASSWORD_MIN_LENGTH}+ characters)`}
                                                aria-label={`New password for ${user.nickname}`}
                                                required
                                            />
                                            <button type="submit">Save</button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setResetUserId(null);
                                                    setNewPassword("");
                                                }}
                                            >
                                                Cancel
                                            </button>
                                        </form>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setResetUserId(user.id);
                                                setNewPassword("");
                                            }}
                                        >
                                            Reset password
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

export default AdminPanel;
