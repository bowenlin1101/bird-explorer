import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import ListBirdsTable from "./ListBirdsTable";
import ListReviews from "./ListReviews";

function formatRating(list) {
    return list.averageRating === null
        ? "No ratings yet"
        : `${list.averageRating.toFixed(1)} / 5 (${list.ratingCount})`;
}

// Start-page section: the 10 most recently modified public lists. Available
// to everyone, logged in or not. Logged-in users can also review a list here.
function PublicLists({ currentUser }) {
    const [lists, setLists] = useState([]);
    const [expandedList, setExpandedList] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    async function loadLists() {
        try {
            setLists(await apiRequest("/open/lists"));
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadLists();
    }, []);

    // Fetch fresh details on expand, so changes by the owner since the summary
    // was loaded are shown. If the list was deleted or made private meanwhile,
    // explain why and refresh the summaries.
    async function handleExpand(listId) {
        setError("");

        try {
            setExpandedList(await apiRequest(`/open/lists/${listId}`));
        } catch (err) {
            setError(err.message);
            setExpandedList(null);
        }

        loadLists();
    }

    if (loading) return <p>Loading public lists...</p>;

    return (
        <section className="public-lists" aria-labelledby="public-lists-title">
            <h2 id="public-lists-title">Recent Public Lists</h2>

            {error && <p className="form-error" role="alert">{error}</p>}

            {expandedList ? (
                <article className="public-list-detail">
                    <button type="button" onClick={() => setExpandedList(null)}>
                        ← Back to all public lists
                    </button>

                    <h3>{expandedList.name}</h3>
                    <p className="list-meta">
                        By {expandedList.nickname} · {expandedList.birdCount} birds ·{" "}
                        {formatRating(expandedList)} · Updated{" "}
                        {new Date(expandedList.modifiedAt).toLocaleString()}
                    </p>

                    <p>{expandedList.description || "No description."}</p>

                    <ListBirdsTable birds={expandedList.birds} />

                    <ListReviews
                        list={expandedList}
                        currentUser={currentUser}
                        onUpdate={(changes) => {
                            setExpandedList(current => ({ ...current, ...changes }));
                            loadLists(); // refresh the average shown on the summaries
                        }}
                    />
                </article>
            ) : lists.length === 0 ? (
                <p>No public lists yet.</p>
            ) : (
                <ul className="public-list-grid">
                    {lists.map(list => (
                        <li key={list.id} className="public-list-card">
                            <h3>{list.name}</h3>
                            <p>By {list.nickname}</p>
                            <p>{list.birdCount} birds</p>
                            <p>Rating: {formatRating(list)}</p>
                            <p className="list-meta">
                                Updated {new Date(list.modifiedAt).toLocaleString()}
                            </p>
                            <button type="button" onClick={() => handleExpand(list.id)}>
                                View list
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

export default PublicLists;
