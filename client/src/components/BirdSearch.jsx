import { useEffect, useState } from "react";

function BirdSearch({ onSearch }) {
    const [searchMode, setSearchMode] = useState("name");
    const [searchText, setSearchText] = useState("");
    const [orders, setOrders] = useState([]);
    const [families, setFamilies] = useState([]);
    const [selectedOrder, setSelectedOrder] = useState("");
    const [selectedFamily, setSelectedFamily] = useState("");
    const [selectedIucn, setSelectedIucn] = useState("");

    useEffect(() => {
        async function loadOrders() {
            const response = await fetch("/api/orders");
            const data = await response.json();
            setOrders(data);
        }

        loadOrders().catch(console.error);
    }, []);

    useEffect(() => {
        if (!selectedOrder) {
            return;
        }

        async function loadFamilies() {
            const response = await fetch(
                `/api/orders/${encodeURIComponent(selectedOrder)}/families`
            );

            const data = await response.json();
            setFamilies(data);
        }

        loadFamilies().catch(console.error);
    }, [selectedOrder]);

    function handleModeChange(event) {
        setSearchMode(event.target.value);
        setSearchText("");
        setSelectedOrder("");
        setSelectedFamily("");
        setSelectedIucn("");
        setFamilies([]);
    }

    function handleSubmit(event) {
        event.preventDefault();

        const filters = {};

        switch (searchMode) {
            case "name":
                filters.search = searchText;
                break;

            case "familyName":
                filters.familySearch = searchText;
                break;

            case "location":
                filters.location = searchText;
                break;

            case "orderFamily":
                if (selectedOrder) {
                    filters.order = selectedOrder;
                }

                if (selectedFamily) {
                    filters.family = selectedFamily;
                }
                break;

            case "iucn":
                if (selectedIucn) {
                    filters.iucn = selectedIucn;
                }
                break;
        }

        onSearch(filters);
    }

    return (
        <form onSubmit={handleSubmit} className="bird-search">
            <h2>Search Birds</h2>

            <label htmlFor="search-mode">Search By:</label>

            <select
                id="search-mode"
                value={searchMode}
                onChange={handleModeChange}
            >
                <option value="name">Bird Name</option>
                <option value="orderFamily">Order & Family</option>
                <option value="familyName">Family Name</option>
                <option value="location">Range / Locality</option>
                <option value="iucn">IUCN Status</option>
            </select>

            {["name", "familyName", "location"].includes(searchMode) && (
                <input
                    type="text"
                    value={searchText}
                    onChange={event => setSearchText(event.target.value)}
                    placeholder="Enter search term..."
                />
            )}

            {searchMode === "orderFamily" && (
                <>
                    <select
                        value={selectedOrder}
                        onChange={event => {
                            setSelectedOrder(event.target.value);
                            setSelectedFamily("");
                            setFamilies([]);
                        }}
                    >
                        <option value="">All Orders</option>

                        {orders.map(order => (
                            <option key={order} value={order}>
                                {order}
                            </option>
                        ))}
                    </select>

                    <select
                        value={selectedFamily}
                        onChange={event => setSelectedFamily(event.target.value)}
                        disabled={!selectedOrder}
                    >
                        <option value="">All Families</option>

                        {families.map(family => (
                            <option key={family} value={family}>
                                {family}
                            </option>
                        ))}
                    </select>
                </>
            )}

            {searchMode === "iucn" && (
                <select
                    value={selectedIucn}
                    onChange={event => setSelectedIucn(event.target.value)}
                >
                    <option value="">All Statuses</option>
                    {["LC", "NT", "VU", "EN", "CR", "EW", "EX", "DD", "NE"].map(code => (
                        <option key={code} value={code}>
                            {code}
                        </option>
                    ))}
                </select>
            )}

            <button type="submit">Search</button>
        </form>
    );
}

export default BirdSearch;