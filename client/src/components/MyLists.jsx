import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { MAX_LISTS_PER_USER } from "../limits";
import ListBirdsTable from "./ListBirdsTable";
import ListEditForm from "./ListEditForm";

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
                By {list.nickname} · {list.birdCount} birds · Updated{" "}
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
    const [commentText, setCommentText] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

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

    async function handleAddComment(e) {
        e.preventDefault();

        const text = commentText.trim();
        if (!text || !activeList) return;

        setSaving(true);
        setError("");

        try {
            const response = await fetch(`/api/lists/${activeList.id}/comments`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({ text })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not add comment.");
            }

            setActiveList((current) => ({
                ...current,
                comments: [...(current.comments ?? []), data]
            }));

            setCommentText("");
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteComment(commentId) {
        if (!window.confirm("Delete this comment?")) return;

        setSaving(true);
        setError("");

        try {
            const response = await fetch(
                `/api/lists/${activeList.id}/comments/${commentId}`,
                {
                    method: "DELETE",
                    credentials: "include"
                }
            );

            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || "Could not delete comment.");
            }

            setActiveList((current) => ({
                ...current,
                comments: (current.comments ?? []).filter(
                    (comment) => comment.id !== commentId
                )
            }));
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function handleEditComment(comment) {
        const text = window.prompt("Edit your comment:", comment.text);
        if (text === null || !text.trim()) return;

        setSaving(true);
        setError("");

        try {
            const response = await fetch(
                `/api/lists/${activeList.id}/comments/${comment.id}`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    credentials: "include",
                    body: JSON.stringify({ text: text.trim() })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not edit comment.");
            }

            setActiveList((current) => ({
                ...current,
                comments: (current.comments ?? []).map((item) =>
                    item.id === comment.id ? data : item
                )
            }));
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function handleRateList(rating) {
        if (!activeList) return;

        setSaving(true);
        setError("");

        try {
            const response = await fetch(`/api/lists/${activeList.id}/ratings`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({ rating })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not submit rating.");
            }

            setActiveList((current) => ({
                ...current,
                ratings: data.ratings
            }));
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
                                <button type="button" onClick={() => setEditing(true)} disabled={saving}>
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
                            To add birds, search on the Birds page, select them and choose
                            &quot;Add to list&quot;.
                        </p>
                    )}

                    <section className="list-feedback">
                        <h2>Ratings</h2>

                        {(() => {
                            const ratings = activeList.ratings ?? [];
                            const average = ratings.length
                                ? ratings.reduce(
                                      (sum, item) => sum + item.rating,
                                      0
                                  ) / ratings.length
                                : 0;

                            const myRating =
                                ratings.find(
                                    (item) =>
                                        String(item.userId) ===
                                        String(currentUserId)
                                )?.rating ?? 0;

                            return (
                                <>
                                    <p>
                                        {ratings.length
                                            ? `${average.toFixed(1)} / 5 (${ratings.length} ${
                                                  ratings.length === 1
                                                      ? "rating"
                                                      : "ratings"
                                              })`
                                            : "No ratings yet"}
                                    </p>

                                    <div
                                        className="rating-buttons"
                                        aria-label="Rate this list"
                                    >
                                        {[1, 2, 3, 4, 5].map((rating) => (
                                            <button
                                                key={rating}
                                                type="button"
                                                onClick={() => handleRateList(rating)}
                                                disabled={saving}
                                                aria-label={`Rate ${rating} out of 5`}
                                                aria-pressed={myRating === rating}
                                                className={
                                                    rating <= myRating
                                                        ? "rating-selected"
                                                        : ""
                                                }
                                            >
                                                ★
                                            </button>
                                        ))}
                                    </div>

                                    <p className="feedback-hint">
                                        Select a star to rate this list. You can
                                        change your rating later.
                                    </p>
                                </>
                            );
                        })()}

                        <h2>Comments</h2>

                        <form
                            className="comment-form"
                            onSubmit={handleAddComment}
                        >
                            <label htmlFor="list-comment">Add a comment</label>
                            <textarea
                                id="list-comment"
                                value={commentText}
                                onChange={(e) => setCommentText(e.target.value)}
                                required
                            />

                            <button
                                type="submit"
                                disabled={saving || !commentText.trim()}
                            >
                                {saving ? "Saving..." : "Post Comment"}
                            </button>
                        </form>

                        {(activeList.comments ?? []).length > 0 ? (
                            <div className="comments-list">
                                {activeList.comments.map((comment) => {
                                    const isCommentAuthor =
                                        String(comment.userId) ===
                                        String(currentUserId);

                                    const canDelete =
                                        isCommentAuthor || isOwner(activeList);

                                    return (
                                        <article
                                            className="comment-card"
                                            key={comment.id}
                                        >
                                            <div className="comment-header">
                                                <strong>{comment.author}</strong>
                                                <time dateTime={comment.createdAt}>
                                                    {new Date(
                                                        comment.createdAt
                                                    ).toLocaleString()}
                                                </time>
                                            </div>

                                            <p>{comment.text}</p>

                                            {(isCommentAuthor || canDelete) && (
                                                <div className="comment-actions">
                                                    {isCommentAuthor && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleEditComment(comment)
                                                            }
                                                            disabled={saving}
                                                        >
                                                            Edit
                                                        </button>
                                                    )}

                                                    {canDelete && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleDeleteComment(
                                                                    comment.id
                                                                )
                                                            }
                                                            disabled={saving}
                                                        >
                                                            Delete
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        ) : (
                            <p>No comments yet.</p>
                        )}
                    </section>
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
