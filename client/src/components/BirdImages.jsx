import { useEffect, useState } from "react";
import { API_BASE, apiRequest } from "../api";

// Horizontally scrollable row of up to 5 images of a bird from the Webtech
// image API. Each image is loaded through our server, so it also works when
// the site is served over HTTPS. Loads separately from the bird's
// details so a slow or unavailable image service never blocks them.
function BirdImages({ birdId, birdName }) {
    const [images, setImages] = useState([]);
    const [status, setStatus] = useState("loading"); // loading | ready | error
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();

        apiRequest(`/birds/${encodeURIComponent(birdId)}/images`, { signal: controller.signal })
            .then(result => {
                setImages(result.images);
                setStatus("ready");
            })
            .catch(err => {
                if (err.name === "AbortError") return;
                setError(err.message);
                setStatus("error");
            });

        return () => controller.abort();
    }, [birdId]);

    return (
        <section className="bird-images" aria-label={`Photos of ${birdName}`}>
            <h3>Photos</h3>

            {status === "loading" && <p>Loading photos...</p>}
            {status === "error" && <p className="form-error" role="alert">{error}</p>}
            {status === "ready" && images.length === 0 && (
                <p className="feedback-hint">No photos are available for this species.</p>
            )}

            {status === "ready" && images.length > 0 && (
                <div className="bird-images-scroller" tabIndex={0}>
                    {images.map((image, index) => (
                        <img
                            key={image.index}
                            src={`${API_BASE}/birds/${encodeURIComponent(birdId)}/images/${image.index}`}
                            alt={`${birdName}, photo ${index + 1} of ${images.length}`}
                            loading="lazy"
                        />
                    ))}
                </div>
            )}
        </section>
    );
}

export default BirdImages;
