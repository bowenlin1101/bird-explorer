// ============================================================================
// CONFIGURATION & UTILITIES
// ============================================================================

const API = {
    birds: "api/birds",
    bird: id => `api/birds/${encodeURIComponent(id)}`,
    lists: "api/lists",
    list: id => `api/lists/${encodeURIComponent(id)}`,
    orders: "api/orders",
    families: (order, language = "0") =>
        `api/orders/${encodeURIComponent(order)}/families?language=${language}`
};

const $ = id => document.getElementById(id);

const STATUS_LABELS = {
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

const state = {
    selectedBirdIds: new Set(),
    filters: {},
    birdRequest: 0,
    ordersRequest: 0,
    familiesRequest: 0,
    detailsRequest: 0
};

async function requestJson(url, options) {
    const response = await fetch(url, options);

    // Handle responses that are not valid JSON.
    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new Error(
            data?.error || `Request failed (${response.status})`
        );
    }

    return data;
}

function jsonOptions(method, body) {
    return {
        method,
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
    };
}

function displayError(element, message) {
    element.textContent = message;
    element.hidden = false;
}

function createTextElement(tag, value) {
    const element = document.createElement(tag);
    element.textContent = value ?? "";
    return element;
}


// ============================================================================
// BIRD SELECTION
// ============================================================================

function birdCheckboxes() {
    return [
        ...document.querySelectorAll(
            '#bird-list input[name="selected-birds"]'
        )
    ];
}

function updateSelectionToolbar() {
    const count = state.selectedBirdIds.size;

    $("selection-count").textContent =
        `${count} bird${count === 1 ? "" : "s"} selected`;

    $("unselect-all").hidden = count === 0;
    $("add-selected").disabled = count === 0;

    // Update Select All based on the currently displayed page.
    const checkboxes = birdCheckboxes();

    const selectedOnPage = checkboxes.filter(
        checkbox => checkbox.checked
    ).length;

    const selectAll = $("select-all");

    selectAll.checked =
        checkboxes.length > 0 &&
        selectedOnPage === checkboxes.length;

    selectAll.indeterminate =
        selectedOnPage > 0 &&
        selectedOnPage < checkboxes.length;
}

function clearBirdSelection() {
    state.selectedBirdIds.clear();

    birdCheckboxes().forEach(checkbox => {
        checkbox.checked = false;
    });

    updateSelectionToolbar();
}

function initSelection() {
    $("select-all").addEventListener("change", event => {
        const checked = event.target.checked;

        for (const checkbox of birdCheckboxes()) {
            checkbox.checked = checked;

            if (checked) {
                state.selectedBirdIds.add(checkbox.value);
            } else {
                state.selectedBirdIds.delete(checkbox.value);
            }
        }

        updateSelectionToolbar();
    });

    $("unselect-all").addEventListener(
        "click",
        clearBirdSelection
    );

    $("add-selected").addEventListener(
        "click",
        openAddToListModal
    );
}


// ============================================================================
// BIRD CARD RENDERING
// ============================================================================

function createBirdCard(id, bird) {
    const card = document.createElement("li");

    // Selection checkbox
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "selected-birds";
    checkbox.value = id;
    checkbox.checked = state.selectedBirdIds.has(id);

    checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
            state.selectedBirdIds.add(id);
        } else {
            state.selectedBirdIds.delete(id);
        }

        updateSelectionToolbar();
    });

    // Scientific name
    const scientificName = createTextElement(
        "em",
        bird.Scientific_name
    );

    const scientificParagraph = document.createElement("p");
    scientificParagraph.append(scientificName);

    // Details button
    const detailsButton = createTextElement(
        "button",
        "View Details"
    );

    detailsButton.type = "button";

    detailsButton.addEventListener("click", () => {
        showBirdDetails(id);
    });

    // Assemble card
    card.append(
        checkbox,

        createTextElement(
            "h4",
            bird.English_name
        ),

        scientificParagraph,

        createTextElement(
            "p",
            `Family: ${bird.Family_e}`
        ),

        createTextElement(
            "p",
            `Conservation Status: ${
                STATUS_LABELS[bird.IUCN] || bird.IUCN
            } (${bird.IUCN})`
        ),

        detailsButton
    );

    return card;
}

function renderBirds(birds) {
    const cards = Object.entries(birds).map(
        ([id, bird]) => createBirdCard(id, bird)
    );

    $("bird-list").replaceChildren(...cards);

    updateSelectionToolbar();
}


// ============================================================================
// BIRD DETAILS MODAL
// ============================================================================

async function showBirdDetails(id) {
    const requestId = ++state.detailsRequest;

    try {
        const bird = await requestJson(API.bird(id));

        // Ignore outdated responses.
        if (requestId !== state.detailsRequest) {
            return;
        }

        $("modal-bird-name").textContent =
            bird.English_name;

        $("modal-scientific-name").textContent =
            bird.Scientific_name;

        // Bird attributes
        const attributes = {
            Order: bird.Order,
            Family: bird.Family,
            "Common Family": bird.Family_e,
            "Conservation Status":
                STATUS_LABELS[bird.IUCN] || bird.IUCN,
            Range: bird.Range || "Not available",
            Locality: bird.Locality || "Not available"
        };

        const nodes = Object.entries(attributes).flatMap(
            ([label, value]) => [
                createTextElement("dt", label),
                createTextElement("dd", value)
            ]
        );

        $("modal-bird-info").replaceChildren(...nodes);

        // eBird link
        const ebirdLink = $("modal-ebird-link");

        if (bird.eBird) {
            ebirdLink.href =
                `https://ebird.org/species/${
                    encodeURIComponent(bird.eBird)
                }`;
        } else {
            ebirdLink.removeAttribute("href");
        }

        ebirdLink.hidden = !bird.eBird;

        // Open modal
        const modal = $("bird-details-modal");

        if (!modal.open) {
            modal.showModal();
        }

    } catch (error) {
        if (requestId !== state.detailsRequest) {
            return;
        }

        console.error(
            "Failed to load bird details:",
            error
        );

        alert("Failed to load bird details.");
    }
}

function initDetailsModal() {
    const modal = $("bird-details-modal");

    // Close button
    $("modal-close").addEventListener("click", () => {
        modal.close();
    });

    // Close when clicking outside the modal content.
    modal.addEventListener("click", event => {
        if (event.target !== modal) {
            return;
        }

        const bounds = modal.getBoundingClientRect();

        const outside =
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom;

        if (outside) {
            modal.close();
        }
    });
}


// ============================================================================
// PAGINATION
// ============================================================================

function createPageButton(label, page, active = false) {
    const button = createTextElement("button", label);

    button.type = "button";
    button.disabled = active;

    if (active) {
        button.setAttribute("aria-current", "page");
    } else {
        button.addEventListener("click", () => {
            loadBirds(page);
        });
    }

    return button;
}

function renderPagination({ page, totalPages }) {
    const buttons = [];

    // Previous button
    if (page > 1) {
        buttons.push(
            createPageButton("← Previous", page - 1)
        );
    }

    // Calculate visible page range.
    const start = Math.max(
        1,
        Math.min(page - 2, totalPages - 4)
    );

    const end = Math.min(
        totalPages,
        start + 4
    );

    // Numbered buttons
    for (let number = start; number <= end; number++) {
        buttons.push(
            createPageButton(
                number,
                number,
                number === page
            )
        );
    }

    // Next button
    if (page < totalPages) {
        buttons.push(
            createPageButton("Next →", page + 1)
        );
    }

    $("pagination").replaceChildren(...buttons);
}


// ============================================================================
// BIRD DATA LOADING
// ============================================================================

async function loadBirds(page = 1, filters = state.filters) {
    // Only the most recent request should update the UI.
    const requestId = ++state.birdRequest;

    state.filters = { ...filters };

    const params = new URLSearchParams({
        page,
        ...state.filters
    });

    try {
        const result = await requestJson(
            `${API.birds}?${params}`
        );

        if (requestId !== state.birdRequest) {
            return;
        }

        renderBirds(result.data);
        renderPagination(result.pagination);

    } catch (error) {
        if (requestId !== state.birdRequest) {
            return;
        }

        console.error(
            "Failed to load birds:",
            error
        );
    }
}


// ============================================================================
// SEARCH & FILTERING
// ============================================================================

function currentSearchMode() {
    return document.querySelector(
        'input[name="search-mode"]:checked'
    ).value;
}

function resetSearchFields() {
    $("bird-search").value = "";
    $("order-select").value = "";

    $("family-select").replaceChildren(
        new Option("Select a family...", "")
    );
    $("family-language").value = "0";
    $("family-select").disabled = true;
    $("iucn-select").value = "";
}

function updateSearchMode() {
    const mode = currentSearchMode();

    // Show only the relevant search fields.
    $("text-search-fields").hidden =
        !["name", "family", "location"].includes(mode);

    $("order-search-fields").hidden =
        mode !== "order";

    $("iucn-search-fields").hidden =
        mode !== "iucn";

    // Update search placeholder.
    const placeholders = {
        name: "Search bird name...",
        family: "Search family name...",
        location: "Search range or locality..."
    };

    $("bird-search").placeholder =
        placeholders[mode] || "";

    // Invalidate pending dropdown requests.
    state.ordersRequest++;
    state.familiesRequest++;

    resetSearchFields();

    // Load orders when entering order search mode.
    if (mode === "order") {
        loadOrders();
    }
}

async function loadOrders() {
    const requestId = ++state.ordersRequest;

    const select = $("order-select");

    select.replaceChildren(
        new Option("Select an order...", "")
    );

    select.disabled = true;

    try {
        const orders = await requestJson(API.orders);

        if (requestId !== state.ordersRequest) {
            return;
        }

        orders.forEach(order => {
            select.add(new Option(order, order));
        });

        select.disabled = false;

    } catch (error) {
        if (requestId === state.ordersRequest) {
            console.error(
                "Failed to load orders:",
                error
            );
        }
    }
}

async function loadFamilies(order) {
    const requestId = ++state.familiesRequest;

    const select = $("family-select");

    select.replaceChildren(
        new Option("Select a family...", "")
    );

    select.disabled = true;

    if (!order) {
        return;
    }

    try {
        const families = await requestJson(
            API.families(order, $("family-language").value)
        );

        if (requestId !== state.familiesRequest) {
            return;
        }

        families.forEach(family => {
            select.add(new Option(family, family));
        });

        select.disabled = false;

    } catch (error) {
        if (requestId === state.familiesRequest) {
            console.error(
                "Failed to load families:",
                error
            );
        }
    }
}

function submitSearch(event) {
    event.preventDefault();

    const mode = currentSearchMode();
    const search = $("bird-search").value.trim();

    if (["name", "family", "location"].includes(mode)) {
        if (search.length < 4) {
            alert("Please enter at least 4 characters.");
            return;
        }
    }

    const filterKeys = {
        name: "search",
        family: "familySearch",
        location: "location"
    };

    const key = filterKeys[mode];

    if (key) {
        loadBirds(1, { [key]: search });
    }
}

function initSearch() {
    // Search mode changes
    document.querySelectorAll(
        'input[name="search-mode"]'
    ).forEach(input => {
        input.addEventListener(
            "change",
            updateSearchMode
        );
    });

    // Order changes
    $("order-select").addEventListener(
        "change",
        event => {
            loadFamilies(event.target.value);
        }
    );

    $("family-language").addEventListener("change", () => {
        loadFamilies($("order-select").value);
    });

    // Family changes
    $("family-select").addEventListener(
        "change",
        event => {
            const order = $("order-select").value;
            const family = event.target.value;

            if (order && family) {
                loadBirds(1, {
                    order,
                    family
                });
            }
        }
    );

    // Conservation status changes
    $("iucn-select").addEventListener(
        "change",
        event => {
            const iucn = event.target.value;

            if (iucn) {
                loadBirds(1, { iucn });
            }
        }
    );

    // Search form
    $("search-form").addEventListener(
        "submit",
        submitSearch
    );

    // Clear custom validation errors.
    $("bird-search").addEventListener(
        "input",
        event => {
            event.target.setCustomValidity("");
        }
    );
}


// ============================================================================
// LIST MANAGEMENT
// ============================================================================

const listForm = {
    get modal() {
        return $("add-to-list-modal");
    },

    get error() {
        return $("create-list-error");
    },

    get submit() {
        return $("submit-create-list");
    }
};

async function loadListOptions() {
    const select = $("list-select");

    // Placeholder option
    const placeholder = new Option(
        "Select a list...",
        ""
    );

    placeholder.disabled = true;
    placeholder.selected = true;

    select.replaceChildren(placeholder);

    // Retrieve existing lists.
    const lists = await requestJson(API.lists);

    lists.forEach(list => {
        select.add(
            new Option(list.name, list.id)
        );
    });

    // Option to create a new list.
    select.add(
        new Option("+ Create New List", "new")
    );
}

async function openAddToListModal() {
    if (state.selectedBirdIds.size === 0) {
        return;
    }

    $("add-to-list-count").textContent =
        `${state.selectedBirdIds.size} bird(s) selected`;

    // Reset form.
    $("create-list-form").reset();

    $("new-list-fields").hidden = true;
    $("list-name").required = false;

    listForm.error.hidden = true;

    listForm.submit.textContent = "Add Birds";
    listForm.submit.disabled = true;

    // Open modal immediately.
    listForm.modal.showModal();

    try {
        await loadListOptions();

    } catch (error) {
        displayError(
            listForm.error,
            error.message
        );

    } finally {
        listForm.submit.disabled = false;
    }
}

function onListSelectionChange(event) {
    const creatingNew =
        event.target.value === "new";

    $("new-list-fields").hidden = !creatingNew;
    $("list-name").required = creatingNew;

    listForm.submit.textContent =
        creatingNew ? "Create List" : "Add Birds";
}

async function submitListForm(event) {
    event.preventDefault();

    const selectedList = $("list-select").value;

    const name = $("list-name").value.trim();
    const description = $("list-description").value.trim();

    listForm.error.hidden = true;

    // Validate list selection.
    if (!selectedList) {
        return displayError(
            listForm.error,
            "Please select a list."
        );
    }

    const creatingNew = selectedList === "new";

    // Validate new list name.
    if (
        creatingNew &&
        (name.length === 0 || [...name].length > 20)
    ) {
        return displayError(
            listForm.error,
            "List name must be between 1 and 20 characters."
        );
    }

    // Validate description.
    if (
        creatingNew &&
        description.length > 500
    ) {
        return displayError(
            listForm.error,
            "Description cannot exceed 500 characters."
        );
    }

    listForm.submit.disabled = true;

    try {
        const addBirdIds = [...state.selectedBirdIds];

        if (creatingNew) {
            // Create a new list containing selected birds.
            await requestJson(
                API.lists,
                jsonOptions("POST", {
                    name,
                    description,
                    addBirdIds
                })
            );

        } else {
            // Add selected birds to an existing list.
            await requestJson(
                API.list(selectedList),
                jsonOptions("PATCH", {
                    addBirdIds
                })
            );
        }

        // Close modal and clear selection.
        listForm.modal.close();

        clearBirdSelection();

        alert("Birds added successfully!");

    } catch (error) {
        displayError(
            listForm.error,
            error.message
        );

    } finally {
        listForm.submit.disabled = false;
    }
}

function initListModal() {
    // Cancel button
    $("cancel-create-list").addEventListener(
        "click",
        () => {
            listForm.modal.close();
        }
    );

    // Existing/new list selection
    $("list-select").addEventListener(
        "change",
        onListSelectionChange
    );

    // Submit form
    $("create-list-form").addEventListener(
        "submit",
        submitListForm
    );
}


// ============================================================================
// APPLICATION INITIALIZATION
// ============================================================================

function init() {
    initSelection();
    initDetailsModal();
    initSearch();
    initListModal();

    updateSelectionToolbar();

    // Load the first page.
    loadBirds();
}

init();