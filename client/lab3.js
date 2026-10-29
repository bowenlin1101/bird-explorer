// ========================================
// Helper Functions
// ========================================

function getConservationStatus(code) {
    const statuses = {
        LC: "Least Concern",
        NT: "Near Threatened",
        VU: "Vulnerable",
        EN: "Endangered",
        CR: "Critically Endangered",
        EW: "Extinct in the Wild",
        EX: "Extinct",
        DD: "Data Deficient",
        NE: "Not Evaluated"
    };

    return statuses[code] || code;
}

const selectedBirdIds = new Set();

function updateSelectionToolbar() {
    const count = selectedBirdIds.size;

    document.getElementById("selection-count").textContent =
        `${count} bird${count === 1 ? "" : "s"} selected`;

    document.getElementById("unselect-all").hidden = count === 0;

    document.getElementById("add-selected").disabled = count === 0;

    // Update Select All checkbox for the current page
    const checkboxes = document.querySelectorAll(
        '#bird-list input[name="selected-birds"]'
    );

    const selectAll = document.getElementById("select-all");

    selectAll.checked =
        checkboxes.length > 0 &&
        [...checkboxes].every(checkbox => checkbox.checked);

    selectAll.indeterminate =
        [...checkboxes].some(checkbox => checkbox.checked) &&
        !selectAll.checked;
}

document.getElementById("select-all").addEventListener("change", (event) => {
    const checked = event.target.checked;

    const checkboxes = document.querySelectorAll(
        '#bird-list input[name="selected-birds"]'
    );

    checkboxes.forEach(checkbox => {
        checkbox.checked = checked;

        if (checked) {
            selectedBirdIds.add(checkbox.value);
        } else {
            selectedBirdIds.delete(checkbox.value);
        }
    });

    updateSelectionToolbar();
});

document.getElementById("unselect-all").addEventListener("click", () => {
    selectedBirdIds.clear();

    document.querySelectorAll(
        '#bird-list input[name="selected-birds"]'
    ).forEach(checkbox => {
        checkbox.checked = false;
    });

    updateSelectionToolbar();
});

// Bird Card Generation
function createBirdCard(id, bird) {
    const li = document.createElement("li");

    // Checkbox
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "selected-birds";
    checkbox.value = id;

    // Restore selection when rendering a new page
    checkbox.checked = selectedBirdIds.has(id);

    checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
            selectedBirdIds.add(id);
        } else {
            selectedBirdIds.delete(id);
        }

        updateSelectionToolbar();
    });

    // Bird name
    const name = document.createElement("h4");
    name.textContent = bird.English_name;

    // Scientific name
    const scientificName = document.createElement("p");
    const em = document.createElement("em");
    em.textContent = bird.Scientific_name;
    scientificName.appendChild(em);

    // Family
    const family = document.createElement("p");
    family.textContent = `Family: ${bird.Family_e}`;

    // Conservation status
    const conservation = document.createElement("p");
    conservation.textContent =
        `Conservation Status: ${getConservationStatus(bird.IUCN)} (${bird.IUCN})`;

    // View details button
    const detailsButton = document.createElement("button");
    detailsButton.type = "button";
    detailsButton.textContent = "View Details";

    detailsButton.addEventListener("click", () => {
        showBirdDetails(id);
    });

    // Assemble card
    li.append(
        checkbox,
        name,
        scientificName,
        family,
        conservation,
        detailsButton
    );

    return li;
}

// Clear existing cards and render bird
function renderBirds(birds) {
    const birdList = document.getElementById("bird-list");

    birdList.replaceChildren();

    // Generate new cards
    for (const [id, bird] of Object.entries(birds)) {
        const card = createBirdCard(id, bird);
        birdList.appendChild(card);
    }
    updateSelectionToolbar();
}


// ========================================
// Bird Details Modal
// ========================================

const modal = document.getElementById("bird-details-modal");

let currentBirdId = null;


async function showBirdDetails(id) {
    currentBirdId = id;

    try {
        const response = await fetch(`api/birds/${encodeURIComponent(id)}`);

        if (!response.ok) {
            throw new Error("Failed to retrieve bird details");
        }

        const bird = await response.json();

        // Bird name
        document.getElementById("modal-bird-name").textContent =
            bird.English_name;

        // Scientific name
        document.getElementById("modal-scientific-name").textContent =
            bird.Scientific_name;

        // Bird attributes
        const birdInfo = document.getElementById("modal-bird-info");
        birdInfo.replaceChildren();

        const attributes = {
            "Order": bird.Order,
            "Family": bird.Family,
            "Common Family": bird.Family_e,
            "Conservation Status": getConservationStatus(bird.IUCN),
            "Range": bird.Range || "Not available",
            "Locality": bird.Locality || "Not available"
        };

        for (const [label, value] of Object.entries(attributes)) {
            const dt = document.createElement("dt");
            dt.textContent = label;

            const dd = document.createElement("dd");
            dd.textContent = value;

            birdInfo.append(dt, dd);
        }

        // eBird link
        const ebirdLink = document.getElementById("modal-ebird-link");

        if (bird.eBird) {
            ebirdLink.href =
                `https://ebird.org/species/${encodeURIComponent(bird.eBird)}`;

            ebirdLink.hidden = false;
        } else {
            ebirdLink.removeAttribute("href");
            ebirdLink.hidden = true;
        }

        // Open modal
        modal.showModal();
    } catch (error) {
        console.error("Failed to load bird details:", error);
        alert("Failed to load bird details.");
    }
}


// Close button
document.getElementById("modal-close").addEventListener("click", () => {
    modal.close();
});


// Close when clicking outside the modal
modal.addEventListener("click", (event) => {
    if (event.target !== modal) return;

    // Only close when the click is outside the dialog's content box
    const rect = modal.getBoundingClientRect();

    const outside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;

    if (outside) {
        modal.close();
    }
});

document.getElementById("add-selected").addEventListener("click", () => {
    openAddToListModal();
});

document.getElementById("cancel-create-list").addEventListener("click", () => {
    addToListModal.close();
});

const addToListModal = document.getElementById("add-to-list-modal");

async function openAddToListModal() {
    if (selectedBirdIds.size === 0) {
        return;
    }

    document.getElementById("add-to-list-count").textContent =
        `${selectedBirdIds.size} bird(s) selected`;

    document.getElementById("create-list-form").reset();

    document.getElementById("new-list-fields").hidden = true;
    document.getElementById("list-name").required = false;

    document.getElementById("create-list-error").hidden = true;

    const submitButton = document.getElementById("submit-create-list");
    submitButton.textContent = "Add Birds";

    // Open immediately, then retrieve lists
    addToListModal.showModal();

    try {
        submitButton.disabled = true;

        await loadListOptions();

    } catch (error) {
        const errorElement = document.getElementById("create-list-error");

        errorElement.textContent = error.message;
        errorElement.hidden = false;

    } finally {
        submitButton.disabled = false;
    }
}

async function loadListOptions() {
    const select = document.getElementById("list-select");

    // Clear existing options
    select.replaceChildren();

    // Placeholder
    const placeholder = new Option("Select a list...", "");
    placeholder.disabled = true;
    placeholder.selected = true;
    select.add(placeholder);

    // Retrieve existing lists
    const response = await fetch("api/lists");

    if (!response.ok) {
        throw new Error("Failed to retrieve lists");
    }

    const lists = await response.json();

    for (const list of lists) {
        select.add(new Option(list.name, list.id));
    }

    // Create new list option
    select.add(new Option("+ Create New List", "new"));
}

document.getElementById("list-select").addEventListener("change", (event) => {
    const creatingNew = event.target.value === "new";

    const fields = document.getElementById("new-list-fields");
    const nameInput = document.getElementById("list-name");
    const submitButton = document.getElementById("submit-create-list");

    fields.hidden = !creatingNew;
    nameInput.required = creatingNew;

    submitButton.textContent = creatingNew ? "Create List" : "Add Birds";
});

document.getElementById("create-list-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    const selectedList = document.getElementById("list-select").value;

    const name = document.getElementById("list-name").value.trim();
    const description = document.getElementById("list-description").value.trim();

    const errorElement = document.getElementById("create-list-error");
    const submitButton = document.getElementById("submit-create-list");

    errorElement.hidden = true;

    if (!selectedList) {
        errorElement.textContent = "Please select a list.";
        errorElement.hidden = false;
        return;
    }

    const creatingNew = selectedList === "new";

    if (creatingNew && (name.length === 0 || Array.from(name).length > 20)) {
        errorElement.textContent = "List name must be between 1 and 20 characters.";
        errorElement.hidden = false;
        return;
    }

    if (creatingNew && description.length > 500) {
        errorElement.textContent = "Description cannot exceed 500 characters.";
        errorElement.hidden = false;
        return;
    }

    submitButton.disabled = true;

    try {
        let response;

        if (creatingNew) {
            response = await fetch("api/lists", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name,
                    description,
                    birdIds: [...selectedBirdIds]
                })
            });

        } else {
            response = await fetch(`api/lists/${encodeURIComponent(selectedList)}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    birdIds: [...selectedBirdIds]
                })
            });
        }
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Failed to save birds");
        }

        addToListModal.close();

        // Clear selected birds
        selectedBirdIds.clear();

        document.querySelectorAll(
            '#bird-list input[name="selected-birds"]'
        ).forEach(checkbox => {
            checkbox.checked = false;
        });

        updateSelectionToolbar();

        alert("Birds added successfully!");

    } catch (error) {
        errorElement.textContent = error.message;
        errorElement.hidden = false;

    } finally {
        submitButton.disabled = false;
    }
});

function renderPagination(pagination) {
    const nav = document.getElementById("pagination");
    nav.replaceChildren();

    const { page, totalPages } = pagination;

    // Previous button
    if (page > 1) {
        nav.appendChild(createPageButton("← Previous", page - 1));
    }

    // Calculate visible page range
    let start = Math.max(1, page - 2);
    let end = Math.min(totalPages, start + 4);

    start = Math.max(1, end - 4);

    // Numbered page buttons
    for (let i = start; i <= end; i++) {
        const button = createPageButton(i, i);

        if (i === page) {
            button.disabled = true;
            button.setAttribute("aria-current", "page");
        }

        nav.appendChild(button);
    }

    // Next button
    if (page < totalPages) {
        nav.appendChild(createPageButton("Next →", page + 1));
    }
}

function createPageButton(label, page) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = label;

    button.addEventListener("click", () => {
        loadBirds(page);
    });

    return button;
}

const searchModeInputs = document.querySelectorAll(
    'input[name="search-mode"]'
);

const textFields = document.getElementById("text-search-fields");
const orderFields = document.getElementById("order-search-fields");
const iucnFields = document.getElementById("iucn-search-fields");

searchModeInputs.forEach(radio => {
    radio.addEventListener("change", async () => {
        const mode = document.querySelector(
            'input[name="search-mode"]:checked'
        ).value;

        textFields.hidden = !["name", "family", "location"].includes(mode);
        orderFields.hidden = mode !== "order";
        iucnFields.hidden = mode !== "iucn";

        const searchInput = document.getElementById("bird-search");

        const placeholders = {
            name: "Search bird name...",
            family: "Search family name...",
            location: "Search range or locality..."
        };

        searchInput.placeholder = placeholders[mode] || "";

        // Reset inactive search fields
        searchInput.value = "";
        document.getElementById("order-select").value = "";

        const familySelect = document.getElementById("family-select");

        familySelect.replaceChildren(
            new Option("Select a family...", "")
        );

        familySelect.disabled = true;
        document.getElementById("iucn-select").value = "";

        // Fetch orders when this search mode is selected
        if (mode === "order") {
            await loadOrders();
        }
    });
});

document.getElementById("family-select").addEventListener("change", (event) => {
    const family = event.target.value;
    const order = document.getElementById("order-select").value;

    if (!order || !family) return;

    loadBirds(1, { order, family });
});

async function loadOrders() {
    const select = document.getElementById("order-select");

    select.replaceChildren(new Option("Select an order...", ""));
    select.disabled = true;

    try {
        const response = await fetch("api/orders");

        if (!response.ok) {
            throw new Error("Failed to retrieve orders");
        }

        const orders = await response.json();

        for (const order of orders) {
            select.add(new Option(order, order));
        }

    } catch (error) {
        console.error("Failed to load orders:", error);
    } finally {
        select.disabled = false;
    }
}

document.getElementById("order-select").addEventListener("change", async (event) => {
    const order = event.target.value;
    const familySelect = document.getElementById("family-select");

    // Clear previously loaded families
    familySelect.replaceChildren(
        new Option("Select a family...", "")
    );

    familySelect.disabled = true;

    if (!order) return;

    try {
        const response = await fetch(
            `api/orders/${encodeURIComponent(order)}/families?language=0`
        );

        if (!response.ok) {
            throw new Error("Failed to retrieve families");
        }

        const families = await response.json();

        for (const family of families) {
            familySelect.add(new Option(family, family));
        }

        familySelect.disabled = false;

    } catch (error) {
        console.error("Failed to load families:", error);
    }
});

document.getElementById("search-form").addEventListener("submit", (event) => {
    event.preventDefault();

    const mode = document.querySelector(
        'input[name="search-mode"]:checked'
    ).value;

    const search = document.getElementById("bird-search").value.trim();

    if (mode === "name") {
        loadBirds(1, { search });
    } else if (mode === "family") {
        if (search.length < 4) {
            alert("Please enter at least 4 characters.");
            return;
        }

        loadBirds(1, { familySearch: search });
    } else if (mode === "location") {
        if (search.length < 4) {
            alert("Please enter at least 4 characters.");
            return;
        }
    
        loadBirds(1, { location: search });
    }
});

document.getElementById("iucn-select").addEventListener("change", (event) => {
    const iucn = event.target.value;

    if (!iucn) return;

    loadBirds(1, { iucn });
});

// Clear validation errors when the input changes
document.getElementById("bird-search").addEventListener("input", (event) => {
    event.target.setCustomValidity("");
});


let currentPage = 1;
let currentSearch = "";
let currentFilters = {};

async function loadBirds(page = 1, filters = currentFilters) {
    currentPage = page;
    currentFilters = filters;

    const params = new URLSearchParams({
        page,
        ...filters
    });

    console.log("Requesting:", `api/birds?${params}`);

    try {
        const response = await fetch(`api/birds?${params}`);

        if (!response.ok) {
            throw new Error("Failed to retrieve birds");
        }

        const result = await response.json();

        renderBirds(result.data);
        renderPagination(result.pagination);

    } catch (error) {
        console.error("Failed to load birds:", error);
    }
}

// Load the first page when the website opens
loadBirds();