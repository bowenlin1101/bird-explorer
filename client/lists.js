// ============================================================================
// CONFIGURATION & UTILITIES
// ============================================================================

const API = {
    lists: "api/lists",
    list: id => `api/lists/${encodeURIComponent(id)}`,
    comments: id => `api/lists/${encodeURIComponent(id)}/comments`,
    comment: (listId, commentId) =>
        `api/lists/${encodeURIComponent(listId)}/comments/${encodeURIComponent(commentId)}`,
    ratings: id => `api/lists/${encodeURIComponent(id)}/ratings`,
    privacy: id => `api/lists/${encodeURIComponent(id)}/privacy`
};

const $ = id => document.getElementById(id);

const state = {
    currentListId: null,
    originalListName: "",
    removedBirdIds: new Set(),
    detailsRequest: 0
};

async function requestJson(url, options) {
    const response = await fetch(url, options);

    // Some successful responses (e.g. DELETE) may have no JSON body.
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

function createTextElement(tag, value) {
    const element = document.createElement(tag);
    element.textContent = value ?? "";
    return element;
}

function displayError(element, message) {
    element.textContent = message;
    element.hidden = false;
}

function formatDate(date) {
    return new Date(date).toLocaleString();
}

function updateTimestamp(element, date) {
    element.dateTime = date;
    element.textContent = formatDate(date);
}


// ============================================================================
// LIST CARD RENDERING
// ============================================================================

function createListCard(list) {
    const card = document.createElement("li");

    // Privacy badge
    const privacyBadge = createTextElement(
        "span",
        list.private ? "Private" : "Public"
    );

    privacyBadge.classList.add(
        "privacy-badge",
        list.private ? "private-badge" : "public-badge"
    );

    // Bird count
    const count = list.birdIds.length;

    const birdCount = createTextElement(
        "p",
        `${count} bird${count === 1 ? "" : "s"}`
    );

    // View list button
    const viewButton = createTextElement(
        "button",
        "View List"
    );

    viewButton.type = "button";

    viewButton.addEventListener("click", () => {
        showListDetails(list.id);
    });

    // Assemble card
    card.append(
        createTextElement("h4", list.name),
        privacyBadge,
        createTextElement(
            "p",
            list.description || "No description"
        ),
        birdCount,
        viewButton
    );

    return card;
}

function renderLists(lists) {
    const container = $("lists-container");

    if (lists.length === 0) {
        container.replaceChildren(
            createTextElement(
                "li",
                "No lists have been created yet."
            )
        );

        return;
    }

    const cards = lists.map(createListCard);

    container.replaceChildren(...cards);
}


// ============================================================================
// LIST DATA LOADING
// ============================================================================

async function loadLists() {
    try {
        const lists = await requestJson(API.lists);

        renderLists(lists);

    } catch (error) {
        console.error("Failed to load lists:", error);

        $("lists-container").replaceChildren(
            createTextElement(
                "li",
                "Failed to load lists. Please try again."
            )
        );
    }
}

async function showListDetails(id) {
    const requestId = ++state.detailsRequest;

    try {
        const list = await requestJson(API.list(id));

        // Ignore outdated requests.
        if (requestId !== state.detailsRequest) {
            return;
        }

        // Reset editing state.
        state.currentListId = list.id;
        state.originalListName = list.name;
        state.removedBirdIds.clear();

        // Render list information.
        renderListDetails(list);
        renderListBirds(list.birds);

        // Render comments and ratings.
        renderComments(list.comments);
        renderRatings(list.ratings);

        // Reset rating form.
        $("rating-form").reset();
        $("rating-error").hidden = true;

        // Reset privacy status.
        $("privacy-status").textContent = "";

        // Reset save button.
        updateSaveButton();

        // Open modal.
        const modal = $("list-details-modal");

        if (!modal.open) {
            modal.showModal();
        }

    } catch (error) {
        if (requestId !== state.detailsRequest) {
            return;
        }

        console.error(
            "Failed to load list details:",
            error
        );

        alert("Failed to load list details.");
    }
}


// ============================================================================
// LIST DETAILS RENDERING
// ============================================================================

function renderListDetails(list) {
    $("modal-list-name").value = list.name;

    $("modal-list-description").textContent =
        list.description || "No description";

    $("list-privacy").value = String(list.private);

    updateTimestamp(
        $("modal-list-created"),
        list.createdAt
    );

    updateTimestamp(
        $("modal-list-modified"),
        list.modifiedAt
    );
}

function createListBirdCard(bird) {
    const card = document.createElement("li");
    card.classList.add("list-bird");

    // Bird information
    const info = document.createElement("div");

    info.append(
        createTextElement("strong", bird.English_name),
        createTextElement("p", bird.Scientific_name)
    );

    // Removal toggle
    const toggleButton = createTextElement("button", "−");

    toggleButton.type = "button";
    toggleButton.classList.add("remove-bird");

    toggleButton.setAttribute(
        "aria-label",
        `Remove ${bird.English_name}`
    );

    toggleButton.addEventListener("click", () => {
        toggleBirdRemoval(bird, card, toggleButton);
    });

    card.append(info, toggleButton);

    return card;
}

function renderListBirds(birds) {
    const container = $("modal-list-birds");

    if (birds.length === 0) {
        container.replaceChildren(
            createTextElement(
                "li",
                "No birds in this list."
            )
        );

        return;
    }

    const cards = birds.map(createListBirdCard);

    container.replaceChildren(...cards);
}


// ============================================================================
// LIST EDITING
// ============================================================================

function toggleBirdRemoval(bird, card, button) {
    const removed = state.removedBirdIds.has(bird.id);

    if (removed) {
        state.removedBirdIds.delete(bird.id);
    } else {
        state.removedBirdIds.add(bird.id);
    }

    const markedForRemoval = !removed;

    card.classList.toggle(
        "marked-for-removal",
        markedForRemoval
    );

    button.textContent = markedForRemoval ? "+" : "−";

    button.setAttribute(
        "aria-label",
        `${markedForRemoval ? "Restore" : "Remove"} ${bird.English_name}`
    );

    updateSaveButton();
}

function hasPendingChanges() {
    const name = $("modal-list-name").value.trim();

    return (
        state.removedBirdIds.size > 0 ||
        name !== state.originalListName
    );
}

function updateSaveButton() {
    $("save-list").disabled = !hasPendingChanges();
}

function confirmBirdRemovals() {
    if (state.removedBirdIds.size === 0) {
        return true;
    }

    const birdNames = [
        ...document.querySelectorAll(
            "#modal-list-birds .marked-for-removal strong"
        )
    ].map(element => element.textContent);

    return confirm(
        "Are you sure you want to remove the following birds?\n\n" +
        birdNames.map(name => `• ${name}`).join("\n")
    );
}

async function saveListChanges() {
    const listId = state.currentListId;

    if (listId === null || !hasPendingChanges()) {
        return;
    }

    const name = $("modal-list-name").value.trim();
    const nameChanged = name !== state.originalListName;

    // Validate list name.
    if (!name || [...name].length > 20) {
        alert("List name must be between 1 and 20 characters.");
        return;
    }

    // Confirm removals only when birds are being removed.
    if (!confirmBirdRemovals()) {
        return;
    }

    const saveButton = $("save-list");
    saveButton.disabled = true;

    try {
        await requestJson(
            API.list(listId),
            jsonOptions("PATCH", {
                removeBirdIds: [...state.removedBirdIds],
                ...(nameChanged && { name })
            })
        );

        // Refresh list cards and modal.
        await loadLists();
        await showListDetails(listId);

    } catch (error) {
        console.error("Failed to save list:", error);
        alert(error.message);

        updateSaveButton();
    }
}

async function deleteList() {
    const listId = state.currentListId;

    if (listId === null) {
        return;
    }

    const confirmed = confirm(
        "Are you sure you want to delete this list? This cannot be undone."
    );

    if (!confirmed) {
        return;
    }

    const deleteButton = $("delete-list");
    deleteButton.disabled = true;

    try {
        await requestJson(
            API.list(listId),
            { method: "DELETE" }
        );

        // Invalidate any pending details requests.
        state.detailsRequest++;

        // Clear state and close modal.
        state.currentListId = null;
        state.removedBirdIds.clear();

        $("list-details-modal").close();

        // Refresh list cards.
        await loadLists();

    } catch (error) {
        console.error("Failed to delete list:", error);
        alert("Failed to delete list. Please try again.");

    } finally {
        deleteButton.disabled = false;
    }
}


// ============================================================================
// COMMENTS - RENDERING
// ============================================================================

function createCommentCard(comment) {
    const article = document.createElement("article");
    article.classList.add("comment");

    // Comment header
    const header = document.createElement("div");
    header.classList.add("comment-header");

    const author = createTextElement(
        "strong",
        comment.author
    );

    author.classList.add("comment-author");

    const date = document.createElement("time");
    updateTimestamp(date, comment.createdAt);

    header.append(author, date);

    // Comment text
    const text = createTextElement("p", comment.text);
    text.classList.add("comment-text");

    // Edit button
    const editButton = createTextElement("button", "Edit");

    editButton.type = "button";
    editButton.classList.add("edit-comment");

    editButton.addEventListener("click", () => {
        editComment(comment, article);
    });

    article.append(header, text, editButton);

    return article;
}

function renderComments(comments) {
    $("comment-count").textContent = comments.length;

    if (comments.length === 0) {
        $("comments-container").replaceChildren(
            createTextElement(
                "p",
                "No comments yet. Be the first to comment!"
            )
        );

        return;
    }

    // Newest comments first.
    const sortedComments = [...comments].sort(
        (a, b) =>
            new Date(b.createdAt) - new Date(a.createdAt)
    );

    const cards = sortedComments.map(createCommentCard);

    $("comments-container").replaceChildren(...cards);
}


// ============================================================================
// COMMENTS - CREATING
// ============================================================================

async function postComment(event) {
    event.preventDefault();

    const listId = state.currentListId;

    if (listId === null) {
        return;
    }

    const author = $("comment-author").value.trim();
    const text = $("comment-text").value.trim();

    const errorElement = $("comment-error");
    const submitButton = $("post-comment");

    errorElement.hidden = true;

    // Validate author.
    if (!author || author.length > 50) {
        displayError(
            errorElement,
            "Name must be between 1 and 50 characters."
        );

        return;
    }

    // Validate comment.
    if (!text || text.length > 500) {
        displayError(
            errorElement,
            "Comment must be between 1 and 500 characters."
        );

        return;
    }

    submitButton.disabled = true;

    try {
        await requestJson(
            API.comments(listId),
            jsonOptions("POST", {
                author,
                text
            })
        );

        // Clear comment text but preserve the author's name.
        $("comment-text").value = "";

        // Refresh comments without resetting pending list changes.
        const list = await requestJson(API.list(listId));

        if (state.currentListId === listId) {
            renderComments(list.comments);
        }

    } catch (error) {
        console.error("Failed to post comment:", error);

        displayError(
            errorElement,
            error.message
        );

    } finally {
        submitButton.disabled = false;
    }
}


// ============================================================================
// COMMENTS - EDITING
// ============================================================================

function editComment(comment, article) {
    const listId = state.currentListId;

    if (listId === null) {
        return;
    }

    const textElement = article.querySelector(".comment-text");
    const editButton = article.querySelector(".edit-comment");

    // Text editor
    const editor = document.createElement("textarea");

    editor.value = comment.text;
    editor.maxLength = 500;
    editor.rows = 3;

    // Action buttons
    const saveButton = createTextElement("button", "Save");
    const cancelButton = createTextElement("button", "Cancel");

    saveButton.type = "button";
    cancelButton.type = "button";

    const actions = document.createElement("div");
    actions.classList.add("comment-edit-actions");

    actions.append(saveButton, cancelButton);

    // Enter editing mode.
    textElement.hidden = true;
    editButton.hidden = true;

    article.append(editor, actions);
    editor.focus();

    function exitEditingMode() {
        editor.remove();
        actions.remove();

        textElement.hidden = false;
        editButton.hidden = false;
    }

    // Cancel editing.
    cancelButton.addEventListener(
        "click",
        exitEditingMode
    );

    // Save edited comment.
    saveButton.addEventListener("click", async () => {
        const updatedText = editor.value.trim();

        if (!updatedText || updatedText.length > 500) {
            alert(
                "Comment must be between 1 and 500 characters."
            );

            return;
        }

        saveButton.disabled = true;

        try {
            const result = await requestJson(
                API.comment(listId, comment.id),
                jsonOptions("PATCH", {
                    text: updatedText
                })
            );

            // Update displayed comment.
            comment.text = result.text;
            textElement.textContent = result.text;

            exitEditingMode();

        } catch (error) {
            console.error("Failed to edit comment:", error);

            alert(error.message);
            saveButton.disabled = false;
        }
    });
}


// ============================================================================
// RATINGS
// ============================================================================

function renderRatings(ratings) {
    const summary = $("rating-summary");

    if (ratings.length === 0) {
        summary.textContent = "No ratings yet.";
        return;
    }

    const total = ratings.reduce(
        (sum, rating) => sum + rating,
        0
    );

    const average = total / ratings.length;

    summary.textContent =
        `Average: ${average.toFixed(1)} / 5 ` +
        `(${ratings.length} rating${ratings.length === 1 ? "" : "s"})`;
}

async function submitRating(event) {
    event.preventDefault();

    const listId = state.currentListId;

    if (listId === null) {
        return;
    }

    const rating = Number($("rating-select").value);

    const errorElement = $("rating-error");
    const submitButton = $("submit-rating");

    errorElement.hidden = true;

    // Validate rating.
    if (
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
    ) {
        displayError(
            errorElement,
            "Please select a rating between 1 and 5."
        );

        return;
    }

    submitButton.disabled = true;

    try {
        const result = await requestJson(
            API.ratings(listId),
            jsonOptions("POST", { rating })
        );

        // Update summary without resetting pending list changes.
        if (state.currentListId === listId) {
            renderRatings(result.ratings);
            $("rating-form").reset();
        }

    } catch (error) {
        console.error("Failed to submit rating:", error);

        displayError(
            errorElement,
            error.message
        );

    } finally {
        submitButton.disabled = false;
    }
}


// ============================================================================
// PRIVACY
// ============================================================================

async function updateListPrivacy(event) {
    const listId = state.currentListId;

    if (listId === null) {
        return;
    }

    const select = event.target;
    const status = $("privacy-status");

    const isPrivate = select.value === "true";
    const previousValue = String(!isPrivate);

    select.disabled = true;
    status.textContent = "Saving...";

    try {
        const updatedList = await requestJson(
            API.privacy(listId),
            jsonOptions("PATCH", {
                private: isPrivate
            })
        );

        // Update modification timestamp.
        if (state.currentListId === listId) {
            updateTimestamp(
                $("modal-list-modified"),
                updatedList.modifiedAt
            );

            status.textContent = "Saved!";
        }

        // Refresh list cards to update privacy badges.
        await loadLists();

    } catch (error) {
        console.error("Failed to update privacy:", error);

        if (state.currentListId === listId) {
            select.value = previousValue;
            status.textContent = "Failed to save";
        }

    } finally {
        select.disabled = false;
    }
}


// ============================================================================
// MODAL MANAGEMENT
// ============================================================================

function closeListModal() {
    $("list-details-modal").close();

    // Invalidate pending details requests.
    state.detailsRequest++;

    // Clear editing state.
    state.currentListId = null;
    state.removedBirdIds.clear();
}

function initListModal() {
    // Close modal.
    $("close-list-modal").addEventListener(
        "click",
        closeListModal
    );

    // Close modal when clicking outside its content.
    $("list-details-modal").addEventListener("click", event => {
        const modal = event.currentTarget;

        if (event.target !== modal) return;

        const rect = modal.getBoundingClientRect();

        const outside =
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom;

        if (outside) {
            closeListModal();
        }
    });

    // Keep state consistent when the dialog closes via Escape.
    $("list-details-modal").addEventListener(
        "close",
        () => {
            state.detailsRequest++;
            state.currentListId = null;
            state.removedBirdIds.clear();
        }
    );

    // Save list changes.
    $("save-list").addEventListener(
        "click",
        saveListChanges
    );

    // Delete list.
    $("delete-list").addEventListener(
        "click",
        deleteList
    );

    // Update save button when list name changes.
    $("modal-list-name").addEventListener(
        "input",
        updateSaveButton
    );

    // Privacy changes.
    $("list-privacy").addEventListener(
        "change",
        updateListPrivacy
    );
}


// ============================================================================
// COMMENTS & RATINGS INITIALIZATION
// ============================================================================

function initComments() {
    $("comment-form").addEventListener(
        "submit",
        postComment
    );
}

function initRatings() {
    $("rating-form").addEventListener(
        "submit",
        submitRating
    );
}


// ============================================================================
// APPLICATION INITIALIZATION
// ============================================================================

function init() {
    initListModal();
    initComments();
    initRatings();

    // Load all lists.
    loadLists();
}

init();