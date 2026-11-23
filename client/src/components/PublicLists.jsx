import { useEffect, useState } from "react";
import { apiRequest } from "../api";

function formatRating(list) {
    return list.averageRating === null
        ? "No ratings yet"
        : `${list.averageRating.toFixed(1)} / 5 (${list.ratingCount})`;
}

// Start-page section: the 10 most recently modified public lists, for
// everyone, logged in or not. "View list" opens the list on the Lists page.
function PublicLists({ onOpenList }) {
    const [lists, setLists] = useState([]);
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

    if (loading) return <p>Loading public lists...</p>;

    return (
        <section className="public-lists" aria-labelledby="public-lists-title">
            <h2 id="public-lists-title">Recent Public Lists</h2>

            {error && <p className="form-error" role="alert">{error}</p>}

            {lists.length === 0 ? (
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
                            <button type="button" className="secondary-button" onClick={() => onOpenList(list.id)}>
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
