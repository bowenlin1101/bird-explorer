import { useState } from "react";
import { apiRequest } from "../api";
import { LIST_DESCRIPTION_MAX_LENGTH, LIST_NAME_MAX_LENGTH } from "../limits";

// Edit a list's name, description and visibility. Calls onSaved with the
// updated list and a description of what changed.
function ListEditForm({ list, onSaved, onCancel }) {
    const [name, setName] = useState(list.name);
    const [description, setDescription] = useState(list.description ?? "");
    const [isPublic, setIsPublic] = useState(!list.private);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    function describeChanges() {
        const changes = [];
        if (name.trim() !== list.name) changes.push(`name to "${name.trim()}"`);
        if (description.trim() !== (list.description ?? "")) changes.push("description");
        if (isPublic === list.private) changes.push(`visibility to ${isPublic ? "public" : "private"}`);
        return changes;
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");

        if (!name.trim()) {
            setError("List name is required.");
            return;
        }

        const changes = describeChanges();

        if (changes.length === 0) {
            setError("Nothing has changed.");
            return;
        }

        const summary = `Update ${changes.join(", ")}?`;
        const warning = isPublic && list.private
            ? "\n\nAnyone, including visitors who are not logged in, will be able to see this list."
            : "";

        if (!window.confirm(summary + warning)) return;

        setSaving(true);

        try {
            const updated = await apiRequest(`/lists/${list.id}`, {
                method: "PATCH",
                body: {
                    name: name.trim(),
                    description: description.trim(),
                    private: !isPublic
                }
            });

            onSaved(updated, `Updated ${changes.join(", ")}.`);
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <form className="list-edit-form" onSubmit={handleSubmit}>
            <label htmlFor="edit-list-name">List name (required)</label>
            <input
                id="edit-list-name"
                value={name}
                onChange={event => setName(event.target.value)}
                maxLength={LIST_NAME_MAX_LENGTH}
                required
            />

            <label htmlFor="edit-list-description">Description (optional)</label>
            <textarea
                id="edit-list-description"
                value={description}
                onChange={event => setDescription(event.target.value)}
                maxLength={LIST_DESCRIPTION_MAX_LENGTH}
            />

            <label className="checkbox-label">
                <input
                    type="checkbox"
                    checked={isPublic}
                    onChange={event => setIsPublic(event.target.checked)}
                />
                Public (visible to everyone)
            </label>

            {error && <p className="form-error" role="alert">{error}</p>}

            <div className="form-actions">
                <button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save changes"}
                </button>
                <button type="button" onClick={onCancel} disabled={saving}>
                    Cancel
                </button>
            </div>
        </form>
    );
}

export default ListEditForm;
