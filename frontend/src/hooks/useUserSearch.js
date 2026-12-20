import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client.js";

export function useUserSearch(isOpen, searchQuery, onError, delayMs = 300) {
  const [users, setUsers] = useState([]);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    if (!isOpen) {
      setUsers([]);
      return;
    }

    const trimmed = searchQuery.trim();
    const wait = trimmed ? delayMs : 0;
    let controller = null;

    const timeoutId = setTimeout(() => {
      controller = new AbortController();

      async function fetchUsers() {
        try {
          const qs = trimmed ? `?search=${encodeURIComponent(trimmed)}` : "";
          const data = await apiRequest(`/users${qs}`, {
            signal: controller.signal,
          });
          if (!controller.signal.aborted) {
            setUsers(data.users || []);
          }
        } catch (err) {
          if (err?.name === "AbortError" || controller.signal.aborted) return;
          if (onErrorRef.current) {
            onErrorRef.current(err?.message || "Failed to load users.");
          }
        }
      }

      fetchUsers();
    }, wait);

    return () => {
      clearTimeout(timeoutId);
      controller?.abort();
    };
  }, [isOpen, searchQuery, delayMs]);

  return users;
}