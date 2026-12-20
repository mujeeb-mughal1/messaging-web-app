import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  apiRequest,
  clearAccessToken,
  refreshAccessToken,
  setAccessToken,
  setAuthFailureHandler,
} from "../api/client.js";
import { disconnectSocket } from "../api/socket.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    disconnectSocket();
    clearAccessToken();
    setUser(null);
  }, []);

  useEffect(() => {
    setAuthFailureHandler(() => {
      disconnectSocket();
      setUser(null);
    });
    return () => {
      setAuthFailureHandler(null);
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      try {
        const token = await refreshAccessToken();
        if (!token) {
          if (active) setUser(null);
          return;
        }

        const data = await apiRequest("/auth/me", { token, skipRefresh: true });
        if (active) {
          setUser(data.user ?? null);
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    hydrateSession();

    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async ({ username, password }) => {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: { username, password },
      skipRefresh: true,
    });

    if (data.accessToken) {
      setAccessToken(data.accessToken);
    }
    setUser(data.user ?? null);
    return data.user;
  }, []);

  const register = useCallback(
    async ({ username, password, display_name, bio = "", avatar_url = "" }) => {
      const data = await apiRequest("/auth/register", {
        method: "POST",
        body: { username, password, display_name, bio, avatar_url },
        skipRefresh: true,
      });

      if (data.accessToken) {
        setAccessToken(data.accessToken);
      }
      setUser(data.user ?? null);
      return data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest("/auth/logout", {
        method: "POST",
        skipRefresh: true,
      });
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      loading,
      login,
      register,
      logout,
      setUser,
    }),
    [user, loading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}