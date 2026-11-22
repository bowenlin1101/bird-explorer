// One search result. When onToggleSelect is given (logged-in users), clicking
// the card selects it for adding to a list.
function BirdCard({
    id,
    bird,
    onViewDetails,
    selected,
    onToggleSelect
}) {
    const selectable = typeof onToggleSelect === "function";

    function handleKeyDown(event) {
        if (event.target !== event.currentTarget) return;

        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onToggleSelect(id);
        }
    }

    const selectionProps = selectable
        ? {
            onClick: () => onToggleSelect(id),
            onKeyDown: handleKeyDown,
            tabIndex: 0,
            role: "button",
            "aria-pressed": selected,
            "aria-label": `${selected ? "Deselect" : "Select"} ${bird.English_name}`
        }
        : {};

    return (
        <article
            className={`bird-card ${selectable ? "selectable" : ""} ${selected ? "selected" : ""}`}
            {...selectionProps}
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