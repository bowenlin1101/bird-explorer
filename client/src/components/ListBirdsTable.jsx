// Shows the birds of a list: English name, scientific name, region and IUCN.
// Shared by the public list view and the user's own list view.
function ListBirdsTable({ birds }) {
    if (birds.length === 0) {
        return <p>This list has no birds yet.</p>;
    }

    return (
        <div className="list-birds-wrapper">
            <table className="list-birds-table">
                <thead>
                    <tr>
                        <th>English name</th>
                        <th>Scientific name</th>
                        <th>Region</th>
                        <th>IUCN</th>
                    </tr>
                </thead>

                <tbody>
                    {birds.map(bird => (
                        <tr key={bird.id}>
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
