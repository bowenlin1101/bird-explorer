function BirdCard({
    id,
    bird,
    onViewDetails,
    selected,
    onToggleSelect
}) {
    function handleKeyDown(event) {
        if (event.target !== event.currentTarget) return;

        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onToggleSelect(id);
        }
    }

    return (
        <article
            className={`bird-card ${selected ? "selected" : ""}`}
            onClick={() => onToggleSelect(id)}
            onKeyDown={handleKeyDown}
            tabIndex={0}
            role="button"
            aria-pressed={selected}
            aria-label={`${selected ? "Deselect" : "Select"} ${bird.English_name}`}
        >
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
                onClick={(event) => event.stopPropagation()}
            >
                View on eBird
            </a>

            <button
                type="button"
                onClick={(event) => {
                    event.stopPropagation();
                    onViewDetails(id);
                }}
            >
                View Details
            </button>
        </article>
    );
}

export default BirdCard;