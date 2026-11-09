import { useEffect, useState } from "react";
import BirdCard from "./components/BirdCard";
import BirdSearch from "./components/BirdSearch";
import Pagination from "./components/Pagination";
import BirdDetailsModal from "./components/BirdDetailsModal";

function App() {
  const [birdsToDisplay, setBirdsToDisplay] = useState([]);
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [selectedBirdId, setSelectedBirdId] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);


  useEffect(() => {
      const controller = new AbortController();

      async function loadBirds() {
          setLoading(true);
          setError("");

          try {
            const params = new URLSearchParams({
              ...filters,
              page: String(page)
            });

              const response = await fetch(`/api/birds?${params}`, {
                  signal: controller.signal
              });

              if (!response.ok) {
                  const result = await response.json();
                  throw new Error(result.error || "Failed to load birds");
              }

              const result = await response.json();

              setBirdsToDisplay(Object.entries(result.data));
              setPagination(result.pagination);

          } catch (error) {
              if (error.name !== "AbortError") {
                  setError(error.message);
              }
          } finally {
              if (!controller.signal.aborted) {
                  setLoading(false);
              }
          }
      }

      loadBirds();

      return () => controller.abort();
  }, [filters, page]);

  function handleSearch(newFilters) {
    setPage(1); //A new search always gets the first page
    setFilters(newFilters);
  }

  return (
    <main>
      <h1>Bird Explorer</h1>

      <BirdSearch onSearch={handleSearch} />

      {error && <p role="alert">{error}</p>}
      <h2>Results</h2>

      {loading && <p>Loading birds...</p>}

      {!loading && error && (
          <p role="alert">{error}</p>
      )}

      {!loading && !error && birdsToDisplay.length === 0 && (
          <p>No birds found.</p>
      )}

      {!loading && !error && birdsToDisplay.length > 0 && (
          <>
              <section className="bird-grid">
                  {birdsToDisplay.map(([id, bird]) => (
                      <BirdCard
                          key={id}
                          id={id}
                          bird={bird}
                          onViewDetails={setSelectedBirdId}
                      />
                  ))}
              </section>

              {pagination && (
                  <Pagination
                      page={page}
                      totalPages={pagination.totalPages}
                      onPageChange={setPage}
                  />
              )}
          </>
      )}
      {selectedBirdId !== null && (
          <BirdDetailsModal
              birdId={selectedBirdId}
              onClose={() => setSelectedBirdId(null)}
          />
      )}
    
    </main>
  );
}

export default App;