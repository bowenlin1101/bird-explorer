import { useEffect, useState } from "react";

// How long a success/status message stays on screen.
export const MESSAGE_DURATION_MS = 5000;

// Like useState for a message string, but the message clears itself after
// MESSAGE_DURATION_MS. Used for "what changed" confirmations; error messages
// use plain state so they stay until the user fixes the problem.
export function useTimedMessage(initialMessage = "") {
    const [message, setMessage] = useState(initialMessage);

    useEffect(() => {
        if (!message) return;

        const timer = setTimeout(() => setMessage(""), MESSAGE_DURATION_MS);
        return () => clearTimeout(timer);
    }, [message]);

    return [message, setMessage];
}
