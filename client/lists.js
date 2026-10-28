// ========================================
// List Card Generation
// ========================================

function createListCard(list) {
    const li = document.createElement("li");

    // List name
    const name = document.createElement("h4");
    name.textContent = list.name;

    // Description
    const description = document.createElement("p");
    description.textContent = list.description || "No description";

    // Number of birds
    const birdCount = document.createElement("p");
    birdCount.textContent =
        `${list.birdIds.length} bird${list.birdIds.length === 1 ? "" : "s"}`;

    // View list button
    const viewButton = document.createElement("button");
    viewButton.type = "button";
    viewButton.textContent = "View List";

    // We'll implement list details later
    viewButton.disabled = true;

    li.append(
        name,
        description,
        birdCount,
        viewButton
    );

    return li;
}


// ========================================
// Render Lists
// ========================================

function renderLists(lists) {
    const container = document.getElementById("lists-container");

    container.replaceChildren();

    if (lists.length === 0) {
        const message = document.createElement("li");
        message.textContent = "No lists have been created yet.";

        container.appendChild(message);
        return;
    }

    for (const list of lists) {
        const card = createListCard(list);
        container.appendChild(card);
    }
}


// ========================================
// Fetch Lists from Backend
// ========================================

async function loadLists() {
    try {
        const response = await fetch("api/lists");

        if (!response.ok) {
            throw new Error(`HTTP error: ${response.status}`);
        }

        const lists = await response.json();

        renderLists(lists);

    } catch (error) {
        console.error("Failed to load lists:", error);

        const container = document.getElementById("lists-container");
        container.replaceChildren();

        const message = document.createElement("li");
        message.textContent = "Failed to load lists. Please try again.";

        container.appendChild(message);
    }
}


// ========================================
// Initialize
// ========================================

loadLists();