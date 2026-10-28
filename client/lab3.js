// Temporary bird data
const birds = {
    "40329BB6": {
        "Order": "Struthioniformes",
        "Family": "Struthionidae",
        "Family_e": "Ostriches",
        "Scientific_name": "Struthio molybdophanes",
        "English_name": "Somali Ostrich",
        "Range": "desert to savanna plains of northeastern Africa, from northern Ethiopia, Djibouti, and Somalia southward through far southeastern South Sudan, and southeastern Kenya",
        "IUCN": "VU",
        "eBird": "ostric3",
        "Locality": "Somaliland."
    },
    "2247CB05": {
        "Order": "Struthioniformes",
        "Family": "Struthionidae",
        "Family_e": "Ostriches",
        "Scientific_name": "Struthio camelus",
        "English_name": "Common Ostrich",
        "Range": "",
        "IUCN": "LC",
        "eBird": "ostric2",
        "Locality": "Syria, Arabia, Lybia, Africa. Restricted type locality, North Africa, Rothschild, supra p. 83; further restricted to Sennar, Stresemann, Orn. Monatsb., 34, 1926, p. 139."
    },
    "FD2456D5": {
        "Order": "Casuariiformes",
        "Family": "Casuariidae",
        "Family_e": "Emu and Cassowaries",
        "Scientific_name": "Dromaius novaehollandiae",
        "English_name": "Emu",
        "Range": "",
        "IUCN": "NE",
        "eBird": "emu1",
        "Locality": "Novae Hollandiae, restricted to Sydney, NSW (fide Mathews, 1910a, The Birds of Australia 1: 3)"
    },
    "8B9D93D8": {
        "Order": "Casuariiformes",
        "Family": "Casuariidae",
        "Family_e": "Emu and Cassowaries",
        "Scientific_name": "Casuarius casuarius",
        "English_name": "Southern Cassowary",
        "Range": "New Guinea, including Aru Islands (off southwestern New Guinea) and northeastern Australia (northern Cape York Peninsula)",
        "IUCN": "LC",
        "eBird": "soucas1",
        "Locality": "Asia, Sumatra, Moluccas, Banda; Ceram, 'corrected type locality, Rothschild, 1900, Trans. Zool. Soc. London, 15, p. 115."
    },
    "7751E0D1": {
        "Order": "Casuariiformes",
        "Family": "Casuariidae",
        "Family_e": "Emu and Cassowaries",
        "Scientific_name": "Casuarius bennetti",
        "English_name": "Dwarf Cassowary",
        "Range": "",
        "IUCN": "LC",
        "eBird": "dwacas1",
        "Locality": "New Britain."
    }
};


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


// Bird Card Generation
function createBirdCard(id, bird) {
    const li = document.createElement("li");

    // Checkbox
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "selected-birds";
    checkbox.value = id;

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
        showBirdDetails(id, bird);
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
}


// ========================================
// Bird Details Modal
// ========================================

const modal = document.getElementById("bird-details-modal");

let currentBirdId = null;


function showBirdDetails(id, bird) {
    currentBirdId = id;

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


renderBirds(birds);