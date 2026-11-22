import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import {
    LIST_DESCRIPTION_MAX_LENGTH,
    LIST_NAME_MAX_LENGTH,
    MAX_LISTS_PER_USER
} from "../limits";

const CREATE_NEW = "create-new";

// Adds the selected search results to one of the user's lists, or to a new
// list. Calls onComplete with a message describing what was saved.
function AddToListModal({ currentUser, selectedBirdIds, onClose, onComplete }) {
    const [lists, setLists] = useState([]);
    const [selectedList, setSelectedList] = useState("");
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [isPublic, setIsPublic] = useState(false); // new lists are private by default
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const atListLimit = lists.length >= MAX_LISTS_PER_USER;

    useEffect(() => {
        async function loadLists() {
            try {
                const allLists = await apiRequest("/lists");

                // The lists endpoint also returns public lists, so show only this user's.
                setLists(allLists.filter(list => String(list.ownerId) === String(currentUser.id)));
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        }

        loadLists();
    }, [currentUser]);

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");

        const creating = selectedList === CREATE_NEW;
        const count = selectedBirdIds.length;

        if (creating && !name.trim()) {
            setError("Enter a name for the new list.");
            return;
        }

        const targetName = creating
            ? name.trim()
            : lists.find(list => String(list.id) === selectedList)?.name;

        const prompt = creating
            ? `Create the ${isPublic ? "public" : "private"} list "${targetName}" with ${count} bird(s)?`
            : `Add ${count} bird(s) to "${targetName}"?`;

        if (!window.confirm(prompt)) return;

        setSaving(true);

        try {
            if (creating) {
                await apiRequest("/lists", {
                    method: "POST",
                    body: {
                        name: name.trim(),
                        description: description.trim(),
                        birdIds: selectedBirdIds,
                        private: !isPublic
                    }
                });

                onComplete(`Created the list "${targetName}" with ${count} bird(s).`);
            } else {
                await apiRequest(`/lists/${selectedList}`, {
                    method: "PATCH",
                    body: { addBirdIds: selectedBirdIds }
                });

                onComplete(`Added ${count} bird(s) to "${targetName}".`);
            }
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <section
                className="add-list-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-list-title"
                onClick={(event) => event.stopPropagation()}
            >
                <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
                    ×
                </button>

                <h2 id="add-list-title">Add to list</h2>
                <p>{selectedBirdIds.length} birds selected</p>

                {loading ? (
                    <p>Loading lists...</p>
                ) : (
                    <form onSubmit={handleSubmit}>
                        <label htmlFor="list-select">Select List</label>
                        <select
                            id="list-select"
                            value={selectedList}
                            onChange={(event) => setSelectedList(event.target.value)}
                            required
                        >
                            <option value="" disabled>
                                Select a list
                            </option>
                            <option value={CREATE_NEW} disabled={atListLimit}>
                                {atListLimit
                                    ? `Create new list (limit of ${MAX_LISTS_PER_USER} reached)`
                                    : "Create new list"}
                            </option>

                            {lists.map((list) => (
                                <option key={list.id} value={list.id}>
                                    {list.name}
                                </option>
                            ))}
                        </select>

                        {selectedList === CREATE_NEW && (
                            <>
                                <label htmlFor="new-list-name">List name (required)</label>
                                <input
                                    id="new-list-name"
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                    maxLength={LIST_NAME_MAX_LENGTH}
                                    required
                                />

                                <label htmlFor="new-list-description">Description (optional)</label>
                                <textarea
                                    id="new-list-description"
                                    value={description}
                                    onChange={(event) => setDescription(event.target.value)}
                                    maxLength={LIST_DESCRIPTION_MAX_LENGTH}
                                />

                                <label className="checkbox-label">
                                    <input
                                        type="checkbox"
                                        checked={isPublic}
                                        onChange={(event) => setIsPublic(event.target.checked)}
                                    />
                                    Public (visible to everyone)
                                </label>
                            </>
                        )}

                        {error && <p className="form-error" role="alert">{error}</p>}

                        <button
                            type="submit"
                            className="login-button"
                            disabled={saving || !selectedList}
                        >
                            {saving ? "Saving..." : selectedList === CREATE_NEW ? "Create list" : "Add to list"}
                        </button>
                    </form>
                )}
            </section>
        </div>
    );
}

export default AddToListModal;
