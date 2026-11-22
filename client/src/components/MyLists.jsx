import { useEffect, useState } from "react";

function MyLists({ currentUser }) {
    const [lists, setLists] = useState([]);
    const [activeList, setActiveList] = useState(null);
    const [selectedBirdIds, setSelectedBirdIds] = useState([]);
    const [commentText, setCommentText] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const currentUserId = currentUser?.id ?? currentUser?.sub;

    function isOwner(list) {
        return String(list.ownerId) === String(currentUserId);
    }

    const myLists = lists.filter((list) => isOwner(list));
    const otherLists = lists.filter((list) => !isOwner(list));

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

                setLists(Array.isArray(data) ? data : data.lists || []);
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        }

        loadLists();
    }, []);

    async function handleOpenList(listId) {
        setError("");
        setSelectedBirdIds([]);

        try {
            const response = await fetch(`/api/lists/${listId}`, {
                credentials: "include"
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not load this list.");
            }

            setActiveList(data.list || data);
        } catch (err) {
            setError(err.message);
        }
    }

    async function handleTogglePrivacy() {
        if (
            activeList.private &&
            !window.confirm(
                "Make this list public? Anyone will be able to view it, including its birds, comments, and ratings."
            )
        ) {
            return;
        }

        if (!activeList || !isOwner(activeList)) return;

        setSaving(true);
        setError("");

        const newPrivacy = !activeList.private;

        try {
            const response = await fetch(
                `/api/lists/${activeList.id}/privacy`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        private: newPrivacy
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not update privacy.");
            }

            setActiveList((current) => ({
                ...current,
                private: data.private
            }));

            setLists((current) =>
                current.map((list) =>
                    list.id === activeList.id
                        ? { ...list, private: data.private }
                        : list
                )
            );
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    function handleToggleSelect(birdId) {
        setSelectedBirdIds((current) =>
            current.some((id) => String(id) === String(birdId))
                ? current.filter((id) => String(id) !== String(birdId))
                : [...current, birdId]
        );
    }

    function handleSelectAll() {
        const allBirdIds = activeList.birds.map((item) =>
            Array.isArray(item) ? item[0] : item.id
        );

        setSelectedBirdIds(allBirdIds);
    }

    function handleUnselectAll() {
        setSelectedBirdIds([]);
    }

    async function handleDeleteSelected() {
        if (selectedBirdIds.length === 0) return;

        const confirmed = window.confirm(
            `Remove ${selectedBirdIds.length} selected birds from this list?`
        );

        if (!confirmed) return;

        setSaving(true);
        setError("");

        try {
            const response = await fetch(`/api/lists/${activeList.id}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({
                    removeBirdIds: selectedBirdIds
                })
            });

            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || "Could not remove selected birds.");
            }

            setActiveList((current) => ({
                ...current,
                birds: current.birds.filter((item) => {
                    const birdId = Array.isArray(item) ? item[0] : item.id;

                    return !selectedBirdIds.some(
                        (id) => String(id) === String(birdId)
                    );
                })
            }));

            setSelectedBirdIds([]);
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteList() {
        if (!window.confirm("Are you sure you want to delete this list?")) {
            return;
        }

        setSaving(true);
        setError("");

        try {
            const response = await fetch(`/api/lists/${activeList.id}`, {
                method: "DELETE",
                credentials: "include"
            });

            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || "Could not delete this list.");
            }

            setLists((current) =>
                current.filter((list) => list.id !== activeList.id)
            );

            setActiveList(null);
            setSelectedBirdIds([]);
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

            {error && <p className="form-error">{error}</p>}

            {activeList ? (
                <div className="list-details">
                    <button
                        type="button"
                        className="back-button"
                        onClick={() => {
                            setActiveList(null);
                            setSelectedBirdIds([]);
                            setError("");
                        }}
                    >
                        ← Back to Lists
                    </button>

                    <div className="list-header">
                        <div>
                            <h2>{activeList.name}</h2>

                            <span
                                className={`privacy-badge ${
                                    activeList.private ? "private" : "public"
                                }`}
                            >
                                {activeList.private ? "🔒 Private" : "🌐 Public"}
                            </span>

                            {activeList.description && (
                                <p>{activeList.description}</p>
                            )}

                            <p>{activeList.birds?.length || 0} birds</p>

                            {isOwner(activeList) && (
                                <button
                                    type="button"
                                    className="privacy-toggle-button"
                                    onClick={handleTogglePrivacy}
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Saving..."
                                        : activeList.private
                                            ? "Make Public"
                                            : "Make Private"}
                                </button>
                            )}
                        </div>

                        {isOwner(activeList) && (
                            <button
                                type="button"
                                className="delete-list-button"
                                onClick={handleDeleteList}
                                disabled={saving}
                            >
                                Delete List
                            </button>
                        )}
                    </div>

                    {activeList.birds?.length > 0 && isOwner(activeList) && (
                        <div className="selection-toolbar">
                            <span>
                                {selectedBirdIds.length} birds selected
                            </span>

                            <button
                                type="button"
                                onClick={handleSelectAll}
                            >
                                Select All
                            </button>

                            <button
                                type="button"
                                onClick={handleUnselectAll}
                            >
                                Unselect All
                            </button>

                            <button
                                type="button"
                                className="delete-selected-button"
                                onClick={handleDeleteSelected}
                                disabled={selectedBirdIds.length === 0 || saving}
                            >
                                {saving ? "Deleting..." : "Delete Selected"}
                            </button>
                        </div>
                    )}

                    {activeList.birds?.length > 0 ? (
                        <div className="list-birds">
                            {activeList.birds.map((item) => {
                                const bird = Array.isArray(item) ? item[1] : item;
                                const birdId = Array.isArray(item) ? item[0] : item.id;

                                const selected = selectedBirdIds.some(
                                    (id) => String(id) === String(birdId)
                                );

                                return (
                                    <article
                                        className={`list-bird ${selected ? "selected" : ""}`}
                                        key={birdId}
                                        onClick={() => {
                                            if (isOwner(activeList)) {
                                                handleToggleSelect(birdId);
                                            }
                                        }}
                                        onKeyDown={(e) => {
                                            if (
                                                isOwner(activeList) &&
                                                (e.key === "Enter" || e.key === " ")
                                            ) {
                                                e.preventDefault();
                                                handleToggleSelect(birdId);
                                            }
                                        }}
                                        role={isOwner(activeList) ? "checkbox" : undefined}
                                        aria-checked={
                                            isOwner(activeList) ? selected : undefined
                                        }
                                        tabIndex={isOwner(activeList) ? 0 : undefined}
                                    >
                                        <h3>{bird.English_name}</h3>
                                        <p>
                                            <em>{bird.Scientific_name}</em>
                                        </p>
                                    </article>
                                );
                            })}
                        </div>
                    ) : (
                        <p>This list has no birds yet.</p>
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
                        <h2>My Lists</h2>

                        {myLists.length > 0 ? (
                            <div className="my-lists-grid">
                                {myLists.map((list) => (
                                    <button
                                        type="button"
                                        className="my-list-card"
                                        key={list.id}
                                        onClick={() => handleOpenList(list.id)}
                                    >
                                        <h3>{list.name}</h3>

                                        <span
                                            className={`privacy-badge ${
                                                list.private ? "private" : "public"
                                            }`}
                                        >
                                            {list.private
                                                ? "🔒 Private"
                                                : "🌐 Public"}
                                        </span>

                                        {list.description && (
                                            <p>{list.description}</p>
                                        )}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <p>You haven’t created any lists yet.</p>
                        )}
                    </section>

                    <section className="list-section">
                        <h2>Public Lists</h2>

                        {otherLists.length > 0 ? (
                            <div className="my-lists-grid">
                                {otherLists.map((list) => (
                                    <button
                                        type="button"
                                        className="my-list-card"
                                        key={list.id}
                                        onClick={() => handleOpenList(list.id)}
                                    >
                                        <h3>{list.name}</h3>

                                        {list.description && (
                                            <p>{list.description}</p>
                                        )}
                                    </button>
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