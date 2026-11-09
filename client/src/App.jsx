import { useEffect, useState } from "react";
import BirdCard from "./components/BirdCard";
import BirdSearch from "./components/BirdSearch";

function App() {
    const [birds, setBirds] = useState([]);
    const [filters, setFilters] = useState({});
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const controller = new AbortController();

        async function loadBirds() {
            setLoading(true);
            setError("");

            try {
                const params = new URLSearchParams({
                    page: "1",
                    ...filters
                });

                const response = await fetch(`/api/birds?${params}`, {
                    signal: controller.signal
                });

                if (!response.ok) {
                    const result = await response.json();
                    throw new Error(result.error || "Failed to load birds");
                }

                const result = await response.json();
                setBirds(Object.entries(result.data));

            } catch (error) {
                if (error.name !== "AbortError") {
                    setError(error.message);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadBirds();

        return () => controller.abort();
    }, [filters]);

    function handleSearch(newFilters) {
        setFilters(newFilters);
    }

    return (
        <main>
            <h1>Bird Explorer</h1>

            <BirdSearch onSearch={handleSearch} />

            {error && <p role="alert">{error}</p>}

            {loading ? (
                <p>Loading birds...</p>
            ) : (
                <>
                    <h2>Results</h2>

                    {birds.length === 0 && !error ? (
                        <p>No birds found.</p>
                    ) : (
                        <section className="bird-grid">
                            {birds.map(([id, bird]) => (
                                <BirdCard
                                    key={id}
                                    id={id}
                                    bird={bird}
                                />
                            ))}
                        </section>
                    )}
                </>
            )}
        </main>
    );
}

export default App;