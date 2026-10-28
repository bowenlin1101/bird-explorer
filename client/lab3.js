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


// Convert IUCN codes into readable labels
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


// Create an HTML card for one bird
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


// Render all birds into the list
function renderBirds(birds) {
    const birdList = document.getElementById("bird-list");

    birdList.replaceChildren();

    for (const [id, bird] of Object.entries(birds)) {
        const card = createBirdCard(id, bird);
        birdList.appendChild(card);
    }
}


document.addEventListener("DOMContentLoaded", () => {
    renderBirds(birds);
})
