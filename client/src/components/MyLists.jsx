import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { useTimedMessage } from "../useTimedMessage";
import { MAX_LISTS_PER_USER } from "../limits";
import ListBirdsTable from "./ListBirdsTable";
import ListEditForm from "./ListEditForm";
import ListReviews from "./ListReviews";

// Card for one list in the overview grid.
function ListCard({ list, showPrivacy, onOpen }) {
    return (
        <button type="button" className="my-list-card" onClick={() => onOpen(list.id)}>
            <h3>{list.name}</h3>

            {showPrivacy && (
                <span className={`privacy-badge ${list.private ? "private" : "public"}`}>
                    {list.private ? "🔒 Private" : "🌐 Public"}
                </span>
            )}

            <p className="list-meta">
                By {list.nickname} · {list.birdCount} birds ·{" "}
                {list.averageRating === null ? "No reviews" : `${list.averageRating.toFixed(1)} / 5`} · Updated{" "}
                {new Date(list.modifiedAt).toLocaleString()}
            </p>

            {list.description && <p>{list.description}</p>}
        </button>
    );
}

// The logged-in user's lists plus other users' public lists. Opening a list
// shows its details; owners can edit, remove birds from, and delete it.
function MyLists({ currentUser }) {
    const [lists, setLists] = useState([]);
    const [activeList, setActiveList] = useState(null);
    const [editing, setEditing] = useState(false);
    const [selectedBirdIds, setSelectedBirdIds] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useTimedMessage();

    const currentUserId = currentUser?.id ?? currentUser?.sub;

    function isOwner(list) {
        return String(list.ownerId) === String(currentUserId);
    }

    const myLists = lists.filter((list) => isOwner(list));
    const otherLists = lists.filter((list) => !isOwner(list));

    async function loadLists() {
        try {
            setLists(await apiRequest("/lists"));
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadLists();
    }, []);

    function showMessage(text) {
        setError("");
        setMessage(text);
    }

    function closeList() {
        setActiveList(null);
        setEditing(false);
        setSelectedBirdIds([]);
        setError("");
        setMessage("");
    }

    async function handleOpenList(listId) {
        setError("");
        setMessage("");
        setSelectedBirdIds([]);
        setEditing(false);

        try {
            setActiveList(await apiRequest(`/lists/${listId}`));
        } catch (err) {
            // The list may have been deleted or made private by its owner.
            setError(err.message);
            loadLists();
        }
    }

    // Apply a saved list to both the detail view and the overview.
    function applyUpdatedList(updated) {
        setActiveList((current) => ({ ...current, ...updated }));
        setLists((current) =>
            current
                .map((list) => (list.id === updated.id ? { ...list, ...updated } : list))
                .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
        );
    }

    function handleToggleSelect(birdId) {
        setSelectedBirdIds((current) =>
            current.includes(birdId)
                ? current.filter((id) => id !== birdId)
                : [...current, birdId]
        );
    }

    async function handleRemoveSelected() {
        if (selectedBirdIds.length === 0) return;

        const names = activeList.birds
            .filter((bird) => selectedBirdIds.includes(bird.id))
            .map((bird) => bird.English_name);

        if (!window.confirm(`Remove ${names.length} bird(s) from "${activeList.name}"?\n\n${names.join("\n")}`)) {
            return;
        }

        setSaving(true);
        setError("");

        try {
            const updated = await apiRequest(`/lists/${activeList.id}`, {
                method: "PATCH",
                body: { removeBirdIds: selectedBirdIds }
            });

            applyUpdatedList(updated);
            setSelectedBirdIds([]);
            showMessage(`Removed ${names.join(", ")} from "${updated.name}".`);
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteList() {
        if (!window.confirm(`Delete the list "${activeList.name}"? This cannot be undone.`)) {
            return;
        }

        setSaving(true);
        setError("");

        try {
            await apiRequest(`/lists/${activeList.id}`, { method: "DELETE" });

            const deletedName = activeList.name;
            setLists((current) => current.filter((list) => list.id !== activeList.id));
            closeList();
            showMessage(`Deleted the list "${deletedName}".`);
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    if (loading) {
        return <p>Loading lists...</p>;
    }

    return (
        <section className="my-lists-page">
            <h1>Lists</h1>

            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p className="form-success" role="status">{message}</p>}

            {activeList ? (
                <div className="list-details">
                    <button type="button" className="back-button" onClick={closeList}>
                        ← Back to Lists
                    </button>

                    <div className="list-header">
                        <div>
                            <h2>{activeList.name}</h2>

                            <span className={`privacy-badge ${activeList.private ? "private" : "public"}`}>
                                {activeList.private ? "🔒 Private" : "🌐 Public"}
                            </span>

                            <p className="list-meta">
                                By {activeList.nickname} · {activeList.birds.length} birds · Created{" "}
                                {new Date(activeList.createdAt).toLocaleString()} · Updated{" "}
                                {new Date(activeList.modifiedAt).toLocaleString()}
                            </p>

                            <p>{activeList.description || "No description."}</p>
                        </div>

                        {isOwner(activeList) && !editing && (
                            <div className="list-owner-actions">
                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() => setEditing(true)}
                                    disabled={saving}
                                >
                                    Edit details
                                </button>
                                <button
                                    type="button"
                                    className="delete-list-button"
                                    onClick={handleDeleteList}
                                    disabled={saving}
                                >
                                    Delete List
                                </button>
                            </div>
                        )}
                    </div>

                    {editing && (
                        <ListEditForm
                            list={activeList}
                            onCancel={() => setEditing(false)}
                            onSaved={(updated, summary) => {
                                applyUpdatedList(updated);
                                setEditing(false);
                                showMessage(summary);
                            }}
                        />
                    )}

                    {isOwner(activeList) && (
                        <div className="selection-toolbar">
                            <span>{selectedBirdIds.length} birds selected</span>

                            <button
                                type="button"
                                onClick={() => setSelectedBirdIds(activeList.birds.map((bird) => bird.id))}
                            >
                                Select All
                            </button>

                            <button type="button" onClick={() => setSelectedBirdIds([])}>
                                Unselect All
                            </button>

                            <button
                                type="button"
                                className="delete-selected-button"
                                onClick={handleRemoveSelected}
                                disabled={selectedBirdIds.length === 0 || saving}
                            >
                                Remove Selected
                            </button>
                        </div>
                    )}

                    <ListBirdsTable
                        birds={activeList.birds}
                        selectedIds={selectedBirdIds}
                        onToggleSelect={isOwner(activeList) ? handleToggleSelect : undefined}
                    />

                    {isOwner(activeList) && (
                        <p className="feedback-hint">
                            Click birds to select them for removal. To add birds, search on the
                            Birds page, select them and choose &quot;Add to list&quot;.
                        </p>
                    )}

                    <ListReviews
                        list={activeList}
                        currentUser={currentUser}
                        isListOwner={isOwner(activeList)}
                        onUpdate={(changes) => applyUpdatedList({ id: activeList.id, ...changes })}
                    />
                </div>
            ) : (
                <>
                    <section className="list-section">
                        <h2>My Lists ({myLists.length} of {MAX_LISTS_PER_USER})</h2>

                        {myLists.length > 0 ? (
                            <div className="my-lists-grid">
                                {myLists.map((list) => (
                                    <ListCard key={list.id} list={list} showPrivacy onOpen={handleOpenList} />
                                ))}
                            </div>
                        ) : (
                            <p>
                                You haven&apos;t created any lists yet. Search for birds on the
                                Birds page, select them and choose &quot;Add to list&quot;.
                            </p>
                        )}
                    </section>

                    <section className="list-section">
                        <h2>Public Lists by Others</h2>

                        {otherLists.length > 0 ? (
                            <div className="my-lists-grid">
                                {otherLists.map((list) => (
                                    <ListCard key={list.id} list={list} onOpen={handleOpenList} />
                                ))}
                            </div>
                        ) : (
                            <p>No public lists from other users yet.</p>
                        )}
                    </section>
                </>
            )}
        </section>
    );
}

export default MyLists;
