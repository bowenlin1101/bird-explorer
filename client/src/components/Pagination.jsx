function Pagination({ page, totalPages, onPageChange }) {
    if (totalPages <= 1) {
        return null;
    }

    // Display up to 5 page numbers.
    const start = Math.max(
        1,
        Math.min(page - 2, totalPages - 4)
    );

    const end = Math.min(totalPages, start + 4);

    const pages = [];

    for (let number = start; number <= end; number++) {
        pages.push(number);
    }

    return (
        <nav className="pagination" aria-label="Bird results pages">
            <button
                onClick={() => onPageChange(page - 1)}
                disabled={page === 1}
            >
                ← Previous
            </button>

            {pages.map(number => (
                <button
                    key={number}
                    onClick={() => onPageChange(number)}
                    disabled={number === page}
                    aria-current={number === page ? "page" : undefined}
                >
                    {number}
                </button>
            ))}

            <button
                onClick={() => onPageChange(page + 1)}
                disabled={page === totalPages}
            >
                Next →
            </button>
        </nav>
    );
}

export default Pagination;