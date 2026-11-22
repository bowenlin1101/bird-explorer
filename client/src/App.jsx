import { useEffect, useState } from "react";
import BirdCard from "./components/BirdCard";
import BirdSearch from "./components/BirdSearch";
import Pagination from "./components/Pagination";
import BirdDetailsModal from "./components/BirdDetailsModal";
import AuthPanel from "./components/AuthPanel";
import AddToListModal from "./components/AddToListModal";
import MyLists from "./components/MyLists";
import AdminPanel from "./components/AdminPanel";
import PublicLists from "./components/PublicLists";
import ChangePasswordModal from "./components/ChangePasswordModal";

function App() {
    const [currentUser, setCurrentUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [showAuthModal, setShowAuthModal] = useState(false);
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [activePage, setActivePage] = useState("birds");
    const [birdsToDisplay, setBirdsToDisplay] = useState([]);
    const [selectedBirdIds, setSelectedBirdIds] = useState([]);
    const [showAddToListModal, setShowAddToListModal] = useState(false);
    const [filters, setFilters] = useState({});
    const [page, setPage] = useState(1);
    const [pagination, setPagination] = useState(null);
    const [selectedBirdId, setSelectedBirdId] = useState(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [listMessage, setListMessage] = useState("");
    // Result of a third-party login, passed back by the server in the URL.
    const [loginNotice] = useState(() => {
        const params = new URLSearchParams(window.location.search);
        if (params.has("loginError")) return { error: true, text: params.get("loginError") };
        if (params.has("login")) return { error: false, text: "Logged in with Beeceptor." };
        return null;
    });

    const isAdmin = currentUser?.role === "admin";

    // Remove the login result from the address bar so a refresh doesn't repeat it.
    useEffect(() => {
        if (loginNotice) {
            window.history.replaceState(null, "", window.location.pathname);
        }
    }, [loginNotice]);

    useEffect(() => {
        async function checkLogin() {
            try {
                const response = await fetch("/api/auth/me", {
                    credentials: "include"
                });
    
                if (response.ok) {
                    const result = await response.json();
                    setCurrentUser(result.user);
                } else {
                    setCurrentUser(null);
                }
            } catch (error) {
                console.error("Failed to check login:", error);
                setCurrentUser(null);
            } finally {
                setAuthLoading(false);
            }
        }
    
        checkLogin();
    }, []);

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

    function handleAuthenticated(user) {
        setCurrentUser(user);
        setShowAuthModal(false);
    }
    
    async function handleLogout() {
        try {
            await fetch("/api/auth/logout", {
                method: "POST",
                credentials: "include"
            });
    
            setCurrentUser(null);
            setShowPasswordModal(false);
            setActivePage("birds");
            setSelectedBirdIds([]);
        } catch (error) {
            console.error("Logout failed:", error);
        }
    }

    function handleToggleSelect(id) {
        setSelectedBirdIds((currentIds) =>
            currentIds.includes(id)
                ? currentIds.filter((birdId) => birdId !== id)
                : [...currentIds, id]
        );
    }

    function handleSelectAllOnPage() {
        const pageBirdIds = birdsToDisplay.map(([id]) => id);
    
        setSelectedBirdIds((currentIds) =>
            [...new Set([...currentIds, ...pageBirdIds])]
        );
    }
    
    function handleUnselectAll() {
        setSelectedBirdIds([]);
    }

    return (
        <>
            <header className="app-header">
                <nav className="main-nav" aria-label="Main navigation">
                    <button
                        type="button"
                        className={activePage === "birds" ? "nav-button active" : "nav-button"}
                        onClick={() => setActivePage("birds")}
                    >
                        Birds
                    </button>

                    <button
                        type="button"
                        className={activePage === "lists" ? "nav-button active" : "nav-button"}
                        onClick={() => setActivePage("lists")}
                    >
                        Lists
                    </button>

                    {isAdmin && (
                        <button
                            type="button"
                            className={activePage === "admin" ? "nav-button active" : "nav-button"}
                            onClick={() => setActivePage("admin")}
                        >
                            Admin
                        </button>
                    )}
                </nav>

                <div className="header-auth">
                    {currentUser ? (
                        <div className="user-controls">
                            {/* Always-visible indicator of site maintenance privilege */}
                            {isAdmin && (
                                <span className="admin-badge" title="You have site maintenance privileges">
                                    🛡 Site Admin
                                </span>
                            )}
                            <span>Logged in as {currentUser.nickname}</span>
                            {currentUser.hasPassword && (
                                <button type="button" onClick={() => setShowPasswordModal(true)} className="logout-button">
                                    Change password
                                </button>
                            )}
                            <button onClick={handleLogout} className="logout-button">Log Out</button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            className="login-button"
                            onClick={() => setShowAuthModal(true)}
                        >
                            Login
                        </button>
                    )}
                </div>
            </header>
            <main>
                

            {showPasswordModal && currentUser && (
                <ChangePasswordModal onClose={() => setShowPasswordModal(false)} />
            )}

            {showAuthModal && !currentUser && (
                <AuthPanel
                    onAuthenticated={handleAuthenticated}
                    onClose={() => setShowAuthModal(false)}
                />
            )}

            {activePage === "birds" ? (
                <>
                    {loginNotice && (
                        <p className={loginNotice.error ? "form-error" : "form-success"} role="status">
                            {loginNotice.text}
                        </p>
                    )}
                    <h1>Bird Explorer</h1>
                    <section className="about" aria-label="About Bird Explorer">
                        <p>
                            Bird Explorer lets you search the world&apos;s birds by name, order,
                            family, region or IUCN conservation status, see each species&apos; details
                            and link through to eBird, and browse bird lists shared by other birders.
                        </p>
                        {!currentUser && (
                            <p>
                                <button type="button" className="link-button" onClick={() => setShowAuthModal(true)}>
                                    Log in or create a free account
                                </button>{" "}
                                to build your own lists, share them publicly, and review other people&apos;s lists.
                            </p>
                        )}
                    </section>
                    <PublicLists currentUser={currentUser} />
                    <BirdSearch onSearch={handleSearch} />

                    {error && <p role="alert">{error}</p>}
                    <h2>Results</h2>

                    {loading && <p>Loading birds...</p>}

                    {!loading && !error && birdsToDisplay.length === 0 && (
                        <p>No birds found.</p>
                    )}

                    {listMessage && <p className="form-success" role="status">{listMessage}</p>}

                    {/* Selecting birds and adding them to lists is only for logged-in users. */}
                    {currentUser && (
                    <div className="selection-toolbar">
                        <span>{selectedBirdIds.length} birds selected</span>

                        <button type="button" onClick={handleSelectAllOnPage}>
                            Select all on page
                        </button>

                        <button type="button" onClick={handleUnselectAll}>
                            Unselect all
                        </button>

                        <button
                            type="button"
                            className="add-to-list-button"
                            disabled={selectedBirdIds.length === 0}
                            onClick={() => {
                                setListMessage("");
                                setShowAddToListModal(true);
                            }}
                        >
                            Add to list
                        </button>
                    </div>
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
                                        selected={selectedBirdIds.includes(id)}
                                        onToggleSelect={currentUser ? handleToggleSelect : undefined}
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

                    {showAddToListModal && currentUser && (
                        <AddToListModal
                            currentUser={currentUser}
                            selectedBirdIds={selectedBirdIds}
                            onClose={() => setShowAddToListModal(false)}
                            onComplete={(message) => {
                                setShowAddToListModal(false);
                                setSelectedBirdIds([]);
                                setListMessage(message);
                            }}
                        />
                    )}
                </>
            ) : activePage === "admin" && isAdmin ? (
                <AdminPanel />
            ) : (
                currentUser ? <MyLists currentUser={currentUser} /> : <p>Please log in to view your lists.</p>
            )}
            
            </main>
        </>
    );
}

export default App;