import { useEffect, useState } from "react";

function MyLists() {
    const [lists, setLists] = useState([]);
    const [activeList, setActiveList] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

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

    if (loading) {
        return <p>Loading lists...</p>;
    }

    return (
        <section className="my-lists-page">
            <h1>My Lists</h1>

            {error && <p className="form-error">{error}</p>}

            {activeList ? (
                <div className="list-details">
                    <button
                        type="button"
                        className="back-button"
                        onClick={() => setActiveList(null)}
                    >
                        ← Back to My Lists
                    </button>

                    <h2>{activeList.name}</h2>
                    {activeList.description && <p>{activeList.description}</p>}

                    {activeList.birds?.length ? (
                        <div className="list-birds">
                            {activeList.birds.map((item) => {
                                const bird = Array.isArray(item) ? item[1] : item;
                                const birdId = Array.isArray(item) ? item[0] : item.id;

                                return (
                                    <article className="list-bird" key={birdId}>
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
                </div>
            ) : lists.length > 0 ? (
                <div className="my-lists-grid">
                    {lists.map((list) => (
                        <button
                            type="button"
                            className="my-list-card"
                            key={list.id}
                            onClick={() => handleOpenList(list.id)}
                        >
                            <h2>{list.name}</h2>
                            {list.description && <p>{list.description}</p>}
                        </button>
                    ))}
                </div>
            ) : (
                <p>You haven’t created any lists yet.</p>
            )}
        </section>
    );
}

export default MyLists;