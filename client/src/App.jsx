import { useEffect, useState } from "react";
import BirdCard from "./components/BirdCard";

function App() {
    const [birds, setBirds] = useState([]);
    const [error, setError] = useState("");

    useEffect(() => {
        async function loadBirds() {
            try {
                const response = await fetch("/api/birds?page=1");

                if (!response.ok) {
                    throw new Error("Failed to fetch birds");
                }

                const result = await response.json();

                setBirds(Object.entries(result.data));
            } catch (error) {
                setError(error.message);
            }
        }

        loadBirds();
    }, []);

    return (
        <main>
            <h1>Bird Explorer</h1>

            {error && <p>{error}</p>}

            <section className="bird-grid">
                {birds.map(([id, bird]) => (
                    <BirdCard
                        key={id}
                        id={id}
                        bird={bird}
                    />
                ))}
            </section>
        </main>
    );
}

export default App;