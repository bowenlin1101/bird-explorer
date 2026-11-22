// Shows the birds of a list: English name, scientific name, region and IUCN.
// Shared by the public list view and the user's own list view. When
// onToggleSelect is given, each row gets a checkbox (used to remove birds).
function ListBirdsTable({ birds, selectedIds = [], onToggleSelect }) {
    if (birds.length === 0) {
        return <p>This list has no birds yet.</p>;
    }

    const selectable = typeof onToggleSelect === "function";

    return (
        <div className="list-birds-wrapper">
            <table className="list-birds-table">
                <thead>
                    <tr>
                        {selectable && <th scope="col"><span className="visually-hidden">Select</span></th>}
                        <th scope="col">English name</th>
                        <th scope="col">Scientific name</th>
                        <th scope="col">Region</th>
                        <th scope="col">IUCN</th>
                    </tr>
                </thead>

                <tbody>
                    {birds.map(bird => (
                        <tr key={bird.id} className={selectedIds.includes(bird.id) ? "selected" : ""}>
                            {selectable && (
                                <td>
                                    <input
                                        type="checkbox"
                                        checked={selectedIds.includes(bird.id)}
                                        onChange={() => onToggleSelect(bird.id)}
                                        aria-label={`Select ${bird.English_name}`}
                                    />
                                </td>
                            )}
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
