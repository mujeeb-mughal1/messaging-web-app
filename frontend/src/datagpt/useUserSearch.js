import { useEffect, useState } from "react";
import { apiRequest } from "../api/client.js";

export function useUserSearch(isOpen, searchQuery, onError, delayMs = 300) {
  const [users, setUsers] = useState([]);

  useEffect(() => {
    if (!isOpen) return;

    let controller = null;

    const timeoutId = setTimeout(() => {
      controller = new AbortController();

      async function fetchUsers() {
        try {
          const trimmed = searchQuery.trim();
          const qs = trimmed ? `?search=${encodeURIComponent(trimmed)}` : "";
          const data = await apiRequest(`/users${qs}`, {
            signal: controller.signal,
          });
          if (!controller.signal.aborted) {
            setUsers(data.users || []);
          }
        } catch (err) {
          if (err?.name === "AbortError" || controller.signal.aborted) return;
          if (onError) {
            onError(err?.message || "Failed to load users.");
          }
        }
      }

      fetchUsers();
    }, delayMs);

    return () => {
      clearTimeout(timeoutId);
      controller?.abort();
    };
  }, [isOpen, searchQuery, onError, delayMs]);

  return isOpen ? users : [];
}