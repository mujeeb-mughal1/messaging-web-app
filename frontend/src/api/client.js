const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3001/api"
).replace(/\/+$/, "");

let accessToken = null;
let refreshPromise = null;
let onAuthFailure = null;

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export function setAccessToken(token) {
  accessToken = typeof token === "string" && token.trim() ? token.trim() : null;
}

export function getAccessToken() {
  return accessToken;
}

export function clearAccessToken() {
  accessToken = null;
}

export function setAuthFailureHandler(handler) {
  onAuthFailure = typeof handler === "function" ? handler : null;
}

function normalizePath(path) {
  return path.startsWith("/") ? path : `/${path}`;
}

async function parseJsonSafe(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

export async function refreshAccessToken() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
      });

      const data = await parseJsonSafe(response);

      if (!response.ok || !data.accessToken) {
        clearAccessToken();
        if (onAuthFailure) {
          onAuthFailure();
        }
        return null;
      }

      setAccessToken(data.accessToken);
      return data.accessToken;
    } catch {
      clearAccessToken();
      if (onAuthFailure) {
        onAuthFailure();
      }
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest(
  path,
  {
    method = "GET",
    body,
    token,
    signal,
    skipRefresh = false,
    headers: customHeaders = {},
  } = {}
) {
  const normalizedPath = normalizePath(path);

  const executeFetch = async (bearerToken) => {
    const headers = { ...customHeaders };

    if (body !== undefined && !(body instanceof FormData)) {
      headers["Content-Type"] = headers["Content-Type"] || "application/json";
    }

    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }

    return fetch(`${API_BASE_URL}${normalizedPath}`, {
      method,
      credentials: "include",
      signal,
      headers,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
    });
  };

  const activeToken = token !== undefined ? token : accessToken;
  let response = await executeFetch(activeToken);

  const isAuthEndpoint =
    normalizedPath.startsWith("/auth/login") ||
    normalizedPath.startsWith("/auth/register") ||
    normalizedPath.startsWith("/auth/refresh") ||
    normalizedPath.startsWith("/auth/logout");

  if (response.status === 401 && !skipRefresh && !isAuthEndpoint) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      response = await executeFetch(newToken);
    }
  }

  const data = await parseJsonSafe(response);

  if (!response.ok) {
    throw new ApiError(
      data.error || `Request failed with status ${response.status}`,
      response.status,
      data
    );
  }

  return data;
}