import { useState } from "react";
import { apiRequest } from "../api";
import { useTimedMessage } from "../useTimedMessage";
import { REVIEW_COMMENT_MAX_LENGTH } from "../limits";

const RATINGS = [1, 2, 3, 4, 5];

function Stars({ rating }) {
    return (
        <span className="stars" aria-label={`${rating} out of 5 stars`}>
            {"★".repeat(rating)}
            <span className="stars-empty">{"★".repeat(5 - rating)}</span>
        </span>
    );
}

// Reviews of a list: average rating, the review form and existing reviews.
// Logged-in users can review public lists (one review each; a new one
// replaces the old). onUpdate receives { reviews, averageRating, ratingCount }.
function ListReviews({ list, currentUser, isListOwner = false, onUpdate }) {
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useTimedMessage();

    const myReview = list.reviews.find(review => review.isMine);

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");
        setMessage("");

        if (rating === 0) {
            setError("Please choose a rating from 1 to 5 stars.");
            return;
        }

        const prompt = myReview
            ? `Replace your earlier review with this ${rating}/5 review?`
            : `Post a ${rating}/5 review for "${list.name}"?`;

        if (!window.confirm(prompt)) return;

        setSaving(true);

        try {
            const result = await apiRequest(`/lists/${list.id}/reviews`, {
                method: "POST",
                body: { rating, comment: comment.trim() }
            });

            onUpdate({
                reviews: [...list.reviews.filter(review => !review.isMine), result.review],
                averageRating: result.averageRating,
                ratingCount: result.ratingCount
            });

            setRating(0);
            setComment("");
            setMessage(result.replaced ? "Your review was updated." : "Your review was posted.");
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(review) {
        const whose = review.isMine ? "your review" : `the review by ${review.nickname}`;
        if (!window.confirm(`Delete ${whose}?`)) return;

        setError("");
        setMessage("");

        try {
            await apiRequest(`/lists/${list.id}/reviews/${review.id}`, { method: "DELETE" });

            const reviews = list.reviews.filter(item => item.id !== review.id);
            const total = reviews.reduce((sum, item) => sum + item.rating, 0);

            onUpdate({
                reviews,
                averageRating: reviews.length ? Math.round((total / reviews.length) * 10) / 10 : null,
                ratingCount: reviews.length
            });

            setMessage(`Deleted ${whose}.`);
        } catch (err) {
            setError(err.message);
        }
    }

    return (
        <section className="list-feedback" aria-labelledby={`reviews-title-${list.id}`}>
            <h2 id={`reviews-title-${list.id}`}>Reviews</h2>

            <p>
                {list.ratingCount
                    ? `Average rating: ${list.averageRating.toFixed(1)} / 5 (${list.ratingCount} ${list.ratingCount === 1 ? "review" : "reviews"})`
                    : "No reviews yet."}
            </p>

            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p className="form-success" role="status">{message}</p>}

            {!currentUser ? (
                <p className="feedback-hint">Log in to add a review.</p>
            ) : list.private ? (
                <p className="feedback-hint">Reviews can only be added to public lists.</p>
            ) : (
                <form className="review-form" onSubmit={handleSubmit}>
                    <fieldset className="rating-buttons">
                        <legend>{myReview ? "Update your rating (required)" : "Your rating (required)"}</legend>
                        {RATINGS.map(value => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setRating(value)}
                                aria-label={`Rate ${value} out of 5`}
                                aria-pressed={rating === value}
                                className={value <= rating ? "rating-selected" : ""}
                            >
                                ★
                            </button>
                        ))}
                    </fieldset>

                    <label htmlFor={`review-comment-${list.id}`}>Comment (optional)</label>
                    <textarea
                        id={`review-comment-${list.id}`}
                        value={comment}
                        onChange={event => setComment(event.target.value)}
                        maxLength={REVIEW_COMMENT_MAX_LENGTH}
                    />
                    <span className="feedback-hint">
                        {comment.length} / {REVIEW_COMMENT_MAX_LENGTH}
                    </span>

                    <button type="submit" disabled={saving}>
                        {saving ? "Saving..." : myReview ? "Update review" : "Post review"}
                    </button>
                </form>
            )}

            {list.reviews.length > 0 && (
                <div className="comments-list">
                    {list.reviews.map(review => (
                        <article className="comment-card" key={review.id}>
                            <div className="comment-header">
                                <strong>{review.nickname}</strong>
                                <Stars rating={review.rating} />
                                <time dateTime={review.createdAt}>
                                    {new Date(review.createdAt).toLocaleString()}
                                </time>
                            </div>

                            {review.comment && <p>{review.comment}</p>}

                            {currentUser && (review.isMine || isListOwner) && (
                                <div className="comment-actions">
                                    <button type="button" onClick={() => handleDelete(review)}>
                                        Delete
                                    </button>
                                </div>
                            )}
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}

export default ListReviews;
