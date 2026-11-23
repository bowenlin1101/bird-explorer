// Shows the birds of a list: English name, scientific name, region and IUCN.
// Shared by the public list view and the user's own list view. When
// onToggleSelect is given, clicking a row (or Enter/Space on it) selects it.
function ListBirdsTable({ birds, selectedIds = [], onToggleSelect }) {
    if (birds.length === 0) {
        return <p>This list has no birds yet.</p>;
    }

    const selectable = typeof onToggleSelect === "function";

    function rowProps(bird) {
        if (!selectable) return {};

        const selected = selectedIds.includes(bird.id);

        return {
            className: `selectable-row${selected ? " selected" : ""}`,
            onClick: () => onToggleSelect(bird.id),
            onKeyDown: event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onToggleSelect(bird.id);
                }
            },
            tabIndex: 0,
            "aria-selected": selected,
            "aria-label": `${selected ? "Deselect" : "Select"} ${bird.English_name}`
        };
    }

    return (
        <div className="list-birds-wrapper">
            <table className="list-birds-table">
                <thead>
                    <tr>
                        <th scope="col">English name</th>
                        <th scope="col">Scientific name</th>
                        <th scope="col">Region</th>
                        <th scope="col">IUCN</th>
                    </tr>
                </thead>

                <tbody>
                    {birds.map(bird => (
                        <tr key={bird.id} {...rowProps(bird)}>
                            <td>{bird.English_name}</td>
                            <td><em>{bird.Scientific_name}</em></td>
                            <td>{bird.Range || "Unknown"}</td>
                            <td>{bird.IUCN || "Unknown"}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default ListBirdsTable;
