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

    //Visibility Badge
    const privacyBadge = document.createElement("span");

    privacyBadge.classList.add("privacy-badge");

    privacyBadge.textContent = list.private ? "Private" : "Public";

    privacyBadge.classList.add(
        list.private ? "private-badge" : "public-badge"
    );

    // Number of birds
    const birdCount = document.createElement("p");
    birdCount.textContent =
        `${list.birdIds.length} bird${list.birdIds.length === 1 ? "" : "s"}`;

    // View list button
    const viewButton = document.createElement("button");
    viewButton.type = "button";
    viewButton.textContent = "View List";

    viewButton.addEventListener("click", () => {
        showListDetails(list.id);
    });

    li.append(
        name,
        privacyBadge,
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

const listModal = document.getElementById("list-details-modal");

let currentListId = null;
let removedBirdIds = new Set();
let originalListName = "";

async function showListDetails(id) {
    try {
        const response = await fetch(`api/lists/${encodeURIComponent(id)}`);

        if (!response.ok) {
            throw new Error("Failed to retrieve list");
        }

        const list = await response.json();
        renderComments(list.comments);
        renderRatings(list.ratings);
        document.getElementById("rating-form").reset();
        document.getElementById("rating-error").hidden = true;

        document.getElementById("list-privacy").value = String(list.private);

        currentListId = list.id;
        removedBirdIds.clear()
        
        document.getElementById("save-list").disabled = true;

        // Display list information
        originalListName = list.name;
        document.getElementById("modal-list-name").value = list.name;

        document.getElementById("modal-list-description").textContent =
            list.description || "No description";

        // Display bird IDs temporarily
        const birdContainer = document.getElementById("modal-list-birds");
        birdContainer.replaceChildren();

        for (const bird of list.birds) {
            const li = document.createElement("li");
            li.classList.add("list-bird");
        
            const info = document.createElement("div");
        
            const name = document.createElement("strong");
            name.textContent = bird.English_name;

            const createdAt = document.getElementById("modal-list-created");
            const modifiedAt = document.getElementById("modal-list-modified");

            createdAt.dateTime = list.createdAt;
            createdAt.textContent = new Date(list.createdAt).toLocaleString();

            modifiedAt.dateTime = list.modifiedAt;
            modifiedAt.textContent = new Date(list.modifiedAt).toLocaleString();
        
            const scientificName = document.createElement("p");
            scientificName.textContent = bird.Scientific_name;
        
            info.append(name, scientificName);
        
            const toggleButton = document.createElement("button");
            toggleButton.type = "button";
            toggleButton.textContent = "−";
            toggleButton.classList.add("remove-bird");
            toggleButton.setAttribute("aria-label", `Remove ${bird.English_name}`);
        
            toggleButton.addEventListener("click", () => {
                if (removedBirdIds.has(bird.id)) {
                    // Restore the bird
                    removedBirdIds.delete(bird.id);
        
                    li.classList.remove("marked-for-removal");
                    toggleButton.textContent = "−";
                    toggleButton.setAttribute("aria-label", `Remove ${bird.English_name}`);
        
                } else {
                    // Mark bird for removal
                    removedBirdIds.add(bird.id);
        
                    li.classList.add("marked-for-removal");
                    toggleButton.textContent = "+";
                    toggleButton.setAttribute("aria-label", `Restore ${bird.English_name}`);
                }
        
                updateSaveButton();
            });
        
            li.append(info, toggleButton);
            birdContainer.appendChild(li);
        }

        if (list.birds.length === 0) {
            const li = document.createElement("li");
            li.textContent = "No birds in this list.";
            birdContainer.appendChild(li);
        }

        listModal.showModal();

    } catch (error) {
        console.error("Failed to load list:", error);
        alert("Failed to load list details.");
    }
}

document.getElementById("close-list-modal").addEventListener("click", () => {
    listModal.close();
});

document.getElementById("delete-list").addEventListener("click", async () => {

    if (!currentListId) return;

    // Ask user to confirm deletion
    const confirmed = confirm(
        "Are you sure you want to delete this list? This cannot be undone."
    );

    if (!confirmed) return;

    const deleteButton = document.getElementById("delete-list");
    deleteButton.disabled = true;

    try {
        const response = await fetch(
            `api/lists/${encodeURIComponent(currentListId)}`,
            { method: "DELETE" }
        );

        if (!response.ok) {
            throw new Error(`Failed to delete list (HTTP ${response.status})`);
        }

        // Close modal
        listModal.close();
        currentListId = null;

        // Refresh displayed lists
        await loadLists();

    } catch (error) {
        console.error("Failed to delete list:", error);
        alert("Failed to delete list. Please try again.");

    } finally {
        deleteButton.disabled = false;
    }
});

function updateSaveButton() {
    const name = document.getElementById("modal-list-name").value.trim();

    const hasChanges =
        removedBirdIds.size > 0 ||
        name !== originalListName;

    document.getElementById("save-list").disabled = !hasChanges;
}

document.getElementById("modal-list-name").addEventListener(
    "input",
    updateSaveButton
);

document.getElementById("save-list").addEventListener("click", async () => {
    if (currentListId === null) return;

    const name = document.getElementById("modal-list-name").value.trim();
    const nameChanged = name !== originalListName;

    // No changes to save
    if (removedBirdIds.size === 0 && !nameChanged) return;

    // Validate the new name
    if (!name || Array.from(name).length > 20) {
        alert("List name must be between 1 and 20 characters.");
        return;
    }

    // Only confirm when removing birds
    if (removedBirdIds.size > 0) {
        const birdNames = [...document.querySelectorAll(
            "#modal-list-birds .marked-for-removal strong"
        )].map(element => element.textContent);

        const confirmed = confirm(
            `Are you sure you want to remove the following birds?\n\n` +
            birdNames.map(name => `• ${name}`).join("\n")
        );

        if (!confirmed) return;
    }

    const saveButton = document.getElementById("save-list");
    saveButton.disabled = true;

    try {
        const response = await fetch(
            `api/lists/${encodeURIComponent(currentListId)}`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    removeBirdIds: [...removedBirdIds],
                    ...(nameChanged && { name })
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Failed to save list");
        }

        // Refresh the list cards and modal
        await loadLists();
        await showListDetails(currentListId);

    } catch (error) {
        console.error("Failed to save list:", error);
        alert(error.message);

        // Restore button based on pending changes
        updateSaveButton();
    }
});

function renderComments(comments) {
    const container = document.getElementById("comments-container");
    const count = document.getElementById("comment-count");

    container.replaceChildren();
    count.textContent = comments.length;

    if (comments.length === 0) {
        const message = document.createElement("p");
        message.textContent = "No comments yet. Be the first to comment!";
        container.appendChild(message);
        return;
    }

    // Display newest comments first
    const sortedComments = [...comments].sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    for (const comment of sortedComments) {
        const article = document.createElement("article");
        article.classList.add("comment");

        const header = document.createElement("div");
        header.classList.add("comment-header");

        const author = document.createElement("strong");
        author.classList.add("comment-author");
        author.textContent = comment.author;

        const date = document.createElement("time");
        date.dateTime = comment.createdAt;
        date.textContent = new Date(comment.createdAt).toLocaleString();

        header.append(author, date);

        const text = document.createElement("p");
        text.classList.add("comment-text");
        text.textContent = comment.text;

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.textContent = "Edit";
        editButton.classList.add("edit-comment");

        editButton.addEventListener("click", () => {
            editComment(comment, article);
        });

        article.append(header, text, editButton);
        container.appendChild(article);
    }
}

document.getElementById("comment-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentListId) return;

    const author = document.getElementById("comment-author").value.trim();
    const text = document.getElementById("comment-text").value.trim();

    const errorElement = document.getElementById("comment-error");
    const submitButton = document.getElementById("post-comment");

    errorElement.hidden = true;

    // Validate inputs
    if (author.length === 0 || author.length > 50) {
        errorElement.textContent = "Name must be between 1 and 50 characters.";
        errorElement.hidden = false;
        return;
    }

    if (text.length === 0 || text.length > 1000) {
        errorElement.textContent = "Comment must be between 1 and 1000 characters.";
        errorElement.hidden = false;
        return;
    }

    submitButton.disabled = true;

    try {
        const response = await fetch(
            `api/lists/${encodeURIComponent(currentListId)}/comments`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    author,
                    text
                })
            }
        );

        if (!response.ok) {
            throw new Error(`Failed to post comment (HTTP ${response.status})`);
        }

        // Clear only the comment text so the user can comment again
        document.getElementById("comment-text").value = "";

        // Refresh comments without resetting pending bird removals
        const listResponse = await fetch(
            `api/lists/${encodeURIComponent(currentListId)}`
        );

        if (!listResponse.ok) {
            throw new Error("Comment posted, but failed to refresh comments");
        }

        const list = await listResponse.json();
        renderComments(list.comments);

    } catch (error) {
        console.error("Failed to post comment:", error);

        errorElement.textContent = error.message;
        errorElement.hidden = false;

    } finally {
        submitButton.disabled = false;
    }
});

function renderRatings(ratings) {
    const summary = document.getElementById("rating-summary");

    if (ratings.length === 0) {
        summary.textContent = "No ratings yet.";
        return;
    }

    const total = ratings.reduce((sum, rating) => sum + rating, 0);
    const average = total / ratings.length;

    summary.textContent =
        `Average: ${average.toFixed(1)} / 5 (${ratings.length} rating${ratings.length === 1 ? "" : "s"})`;
}

document.getElementById("rating-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentListId) return;

    const rating = Number(document.getElementById("rating-select").value);

    const errorElement = document.getElementById("rating-error");
    const submitButton = document.getElementById("submit-rating");

    errorElement.hidden = true;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        errorElement.textContent = "Please select a rating between 1 and 5.";
        errorElement.hidden = false;
        return;
    }

    submitButton.disabled = true;

    try {
        const response = await fetch(
            `api/lists/${encodeURIComponent(currentListId)}/ratings`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ rating })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Failed to submit rating");
        }

        // Update displayed ratings
        renderRatings(result.ratings);

        // Reset dropdown
        document.getElementById("rating-form").reset();

    } catch (error) {
        console.error("Failed to submit rating:", error);

        errorElement.textContent = error.message;
        errorElement.hidden = false;

    } finally {
        submitButton.disabled = false;
    }
});

document.getElementById("list-privacy").addEventListener("change", async (event) => {
    if (currentListId === null) return;

    const select = event.target;
    const status = document.getElementById("privacy-status");

    const isPrivate = select.value === "true";
    const previousValue = String(!isPrivate);

    select.disabled = true;
    status.textContent = "Saving...";

    try {
        const response = await fetch(
            `api/lists/${encodeURIComponent(currentListId)}/privacy`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    private: isPrivate
                })
            }
        );

        if (!response.ok) {
            throw new Error("Failed to update visibility");
        }

        const updatedList = await response.json();

        // Update the modification timestamp
        const modifiedAt = document.getElementById("modal-list-modified");

        modifiedAt.dateTime = updatedList.modifiedAt;
        modifiedAt.textContent =
            new Date(updatedList.modifiedAt).toLocaleString();

        status.textContent = "Saved!";

        // Refresh list cards to update the privacy badges
        await loadLists();

    } catch (error) {
        console.error("Failed to update privacy:", error);

        // Revert the dropdown
        select.value = previousValue;
        status.textContent = "Failed to save";

    } finally {
        select.disabled = false;
    }
});

function editComment(comment, article) {
    const editor = document.createElement("textarea");
    editor.value = comment.text;
    editor.maxLength = 500;
    editor.rows = 3;

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.textContent = "Save";

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.textContent = "Cancel";

    const actions = document.createElement("div");
    actions.classList.add("comment-edit-actions");
    actions.append(saveButton, cancelButton);

    // Replace comment content with editor
    const text = article.querySelector(".comment-text");
    const editButton = article.querySelector(".edit-comment");

    text.hidden = true;
    editButton.hidden = true;

    article.append(editor, actions);
    editor.focus();

    cancelButton.addEventListener("click", () => {
        editor.remove();
        actions.remove();

        text.hidden = false;
        editButton.hidden = false;
    });

    saveButton.addEventListener("click", async () => {
        const updatedText = editor.value.trim();

        if (!updatedText) {
            alert("Comment cannot be empty.");
            return;
        }

        saveButton.disabled = true;

        try {
            const response = await fetch(
                `api/lists/${encodeURIComponent(currentListId)}/comments/${encodeURIComponent(comment.id)}`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        text: updatedText
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Failed to update comment");
            }

            // Update the displayed comment
            comment.text = result.text;
            text.textContent = result.text;

            // Exit editing mode
            editor.remove();
            actions.remove();

            text.hidden = false;
            editButton.hidden = false;

        } catch (error) {
            alert(error.message);
            saveButton.disabled = false;
        }
    });
}

// ========================================
// Initialize
// ========================================

loadLists();