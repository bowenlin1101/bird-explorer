function BirdCard({ id, bird }) {
    return (
        <article className="bird-card">
            <h3>{bird.English_name}</h3>

            <p>
                <em>{bird.Scientific_name}</em>
            </p>

            <p>Family: {bird.Family}</p>
            <p>Conservation Status: {bird.IUCN || "Unknown"}</p>

            <a
                href={`https://ebird.org/species/${bird.eBird}`}
                target="_blank"
                rel="noopener noreferrer"
            >
                View on eBird
            </a>
        </article>
    );
}

export default BirdCard;