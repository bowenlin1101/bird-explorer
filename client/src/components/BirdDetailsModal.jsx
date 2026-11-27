import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import BirdImages from "./BirdImages";

function BirdDetailsModal({ birdId, onClose }) {
    const [bird, setBird] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();

        async function loadBird() {
            setBird(null);
            setLoading(true);
            setError("");

            try {
                setBird(await apiRequest(`/birds/${encodeURIComponent(birdId)}`, {
                    signal: controller.signal
                }));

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

        loadBird();

        return () => controller.abort();
    }, [birdId]);

    return (
        <div 
            className="modal-backdrop" 
            onClick={event => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
        >
            <dialog open className="bird-details-modal">
                <button
                    type="button"
                    className="modal-close"
                    onClick={onClose}
                    aria-label="Close bird details"
                >
                    ×
                </button>

                {loading && <p>Loading bird details...</p>}

                {!loading && error && (
                    <p role="alert">{error}</p>
                )}

                {!loading && !error && bird && (
                    <>
                        <h2>{bird.English_name}</h2>

                        <p>
                            <em>{bird.Scientific_name}</em>
                        </p>

                        <BirdImages birdId={bird.id} birdName={bird.English_name} />

                        <dl>
                            {Object.entries(bird).map(([key, value]) => (
                                <div key={key}>
                                    <dt>{key}</dt>
                                    <dd>{value || "N/A"}</dd>
                                </div>
                            ))}
                        </dl>
                    </>
                )}
            </dialog>
        </div>
    );
}

export default BirdDetailsModal;