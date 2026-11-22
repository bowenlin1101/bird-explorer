import { useEffect, useState } from "react";

function AddToListModal({
    currentUser,
    selectedBirdIds,
    onClose,
    onComplete
}) {
    const [lists, setLists] = useState([]);
    const [selectedList, setSelectedList] = useState("");
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const CREATE_NEW = "create-new";

    useEffect(() => {
        async function loadLists() {
            try {
                const response = await fetch("/api/lists", {
                    credentials: "include"
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.error || "Could not load lists.");
                }

                const allLists = Array.isArray(data) ? data : data.lists || [];

                // The lists endpoint also returns public lists, so show only this user's.
                const userId = currentUser.id ?? currentUser.sub;
                const ownedLists = allLists.filter(
                    (list) => String(list.ownerId) === String(userId)
                );

                setLists(ownedLists);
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

        if (selectedBirdIds.length === 0) {
            setError("Select at least one bird first.");
            return;
        }

        if (selectedList === CREATE_NEW) {
            if (!window.confirm(`Add ${selectedBirdIds.length} selected bird(s) to new list?`)) {
                return;
            }
        } else {
            if (!window.confirm(`Add ${selectedBirdIds.length} selected bird(s) to this list?`)) {
                return;
            }
        }
        
        
        setLoading(true);

        setSaving(true);
        setError("");

        try {
            let response;

            if (selectedList === CREATE_NEW) {
                if (!name.trim()) {
                    setError("Enter a name for the new list.");
                    setSaving(false);
                    return;
                }

                response = await fetch("/api/lists", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        name: name.trim(),
                        description: description.trim(),
                        birdIds: selectedBirdIds,
                        private: true
                    })
                });
            } else {

                response = await fetch(`/api/lists/${selectedList}`, {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        addBirdIds: selectedBirdIds
                    })
                });
            }

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not update the list.");
            }

            onComplete();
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
                <button
                    type="button"
                    className="modal-close"
                    onClick={onClose}
                    aria-label="Close"
                >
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
                            <option value={CREATE_NEW}>Create new list</option>

                            {lists.map((list) => (
                                <option key={list.id} value={list.id}>
                                    {list.name}
                                </option>
                            ))}
                        </select>

                        {selectedList === CREATE_NEW && (
                            <>
                                <label htmlFor="new-list-name">List name</label>
                                <input
                                    id="new-list-name"
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                    required
                                />

                                <label htmlFor="new-list-description">
                                    Description
                                </label>
                                <textarea
                                    id="new-list-description"
                                    value={description}
                                    onChange={(event) =>
                                        setDescription(event.target.value)
                                    }
                                />
                            </>
                        )}

                        {error && <p className="form-error">{error}</p>}

                        <button
                            type="submit"
                            className="login-button"
                            disabled={saving || !selectedList}
                        >
                            {saving ? "Saving..." : "Add to list"}
                        </button>
                    </form>
                )}
            </section>
        </div>
    );
}

export default AddToListModal;