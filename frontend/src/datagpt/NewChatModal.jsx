import { useEffect, useReducer } from "react";
import { apiRequest } from "../api/client.js";
import { useUserSearch } from "../hooks/useUserSearch.js";

const initialModalState = {
  isOpen: false,
  isGroup: false,
  groupName: "",
  search: "",
  selectedIds: [],
  submitting: false,
};

function modalReducer(state, action) {
  switch (action.type) {
    case "OPEN":
      return {
        isOpen: true,
        isGroup: Boolean(action.isGroup),
        groupName: "",
        search: "",
        selectedIds: [],
        submitting: false,
      };
    case "CLOSE":
      return { ...state, isOpen: false, submitting: false };
    case "SET_GROUP_NAME":
      return { ...state, groupName: action.value };
    case "SET_SEARCH":
      return { ...state, search: action.value };
    case "TOGGLE_USER": {
      const exists = state.selectedIds.includes(action.userId);
      return {
        ...state,
        selectedIds: exists
          ? state.selectedIds.filter((id) => id !== action.userId)
          : [...state.selectedIds, action.userId],
      };
    }
    case "SUBMIT_START":
      return { ...state, submitting: true };
    case "SUBMIT_DONE":
      return { ...state, submitting: false };
    default:
      return state;
  }
}

export function NewChatModal({
  openSignal,
  onCreated,
  onError,
  onClearError,
}) {
  const [modal, dispatch] = useReducer(modalReducer, initialModalState);
  const users = useUserSearch(modal.isOpen, modal.search, onError);

  useEffect(() => {
    if (!openSignal) return;
    onClearError();
    dispatch({ type: "OPEN", isGroup: openSignal.isGroup });
  }, [openSignal, onClearError]);

  if (!modal.isOpen) return null;

  async function handleStartDirect(recipientId) {
    if (modal.submitting) return;
    dispatch({ type: "SUBMIT_START" });
    onClearError();
    try {
      const data = await apiRequest("/conversations/direct", {
        method: "POST",
        body: { recipientId },
      });
      await onCreated(data.conversation.id);
      dispatch({ type: "CLOSE" });
    } catch (err) {
      onError(err?.message || "Could not start conversation.");
      dispatch({ type: "SUBMIT_DONE" });
    }
  }

  async function handleCreateGroup(event) {
    event.preventDefault();
    if (!modal.groupName.trim() || modal.selectedIds.length === 0 || modal.submitting) {
      return;
    }

    dispatch({ type: "SUBMIT_START" });
    onClearError();
    try {
      const data = await apiRequest("/conversations/group", {
        method: "POST",
        body: {
          name: modal.groupName.trim(),
          participantIds: modal.selectedIds,
        },
      });
      await onCreated(data.conversation.id);
      dispatch({ type: "CLOSE" });
    } catch (err) {
      onError(err?.message || "Could not create group.");
      dispatch({ type: "SUBMIT_DONE" });
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={() => dispatch({ type: "CLOSE" })}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{modal.isGroup ? "New Group Chat" : "New Direct Message"}</h3>
          <button
            type="button"
            onClick={() => dispatch({ type: "CLOSE" })}
          >
            Close
          </button>
        </div>

        {modal.isGroup && (
          <input
            type="text"
            value={modal.groupName}
            onChange={(e) =>
              dispatch({ type: "SET_GROUP_NAME", value: e.target.value })
            }
            placeholder="Group name (required)"
            className="modal-input"
          />
        )}

        <input
          type="text"
          value={modal.search}
          onChange={(e) =>
            dispatch({ type: "SET_SEARCH", value: e.target.value })
          }
          placeholder="Search users by name or username..."
          className="modal-input"
        />

        <ul className="user-picker-list">
          {users.map((u) => {
            const checked = modal.selectedIds.includes(u.id);
            return (
              <li key={u.id}>
                {modal.isGroup ? (
                  <label className="user-picker-row">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        dispatch({ type: "TOGGLE_USER", userId: u.id })
                      }
                    />
                    <span>
                      <strong>{u.display_name}</strong> (@{u.username})
                    </span>
                  </label>
                ) : (
                  <button
                    type="button"
                    className="user-picker-btn"
                    disabled={modal.submitting}
                    onClick={() => handleStartDirect(u.id)}
                  >
                    <strong>{u.display_name}</strong>
                    <span>@{u.username}</span>
                  </button>
                )}
              </li>
            );
          })}
          {users.length === 0 && (
            <li className="sidebar-empty">No matching users found.</li>
          )}
        </ul>

        {modal.isGroup && (
          <button
            type="button"
            className="auth-submit"
            disabled={
              modal.submitting ||
              !modal.groupName.trim() ||
              modal.selectedIds.length === 0
            }
            onClick={handleCreateGroup}
          >
            {modal.submitting
              ? "Creating Group..."
              : `Create Group (${modal.selectedIds.length} selected)`}
          </button>
        )}
      </div>
    </div>
  );
}import { useEffect, useReducer } from "react";
import { apiRequest } from "../api/client.js";
import { useUserSearch } from "../hooks/useUserSearch.js";

const initialModalState = {
  isOpen: false,
  isGroup: false,
  groupName: "",
  search: "",
  selectedIds: [],
  submitting: false,
};

function modalReducer(state, action) {
  switch (action.type) {
    case "OPEN":
      return {
        isOpen: true,
        isGroup: Boolean(action.isGroup),
        groupName: "",
        search: "",
        selectedIds: [],
        submitting: false,
      };
    case "CLOSE":
      return { ...state, isOpen: false, submitting: false };
    case "SET_GROUP_NAME":
      return { ...state, groupName: action.value };
    case "SET_SEARCH":
      return { ...state, search: action.value };
    case "TOGGLE_USER": {
      const exists = state.selectedIds.includes(action.userId);
      return {
        ...state,
        selectedIds: exists
          ? state.selectedIds.filter((id) => id !== action.userId)
          : [...state.selectedIds, action.userId],
      };
    }
    case "SUBMIT_START":
      return { ...state, submitting: true };
    case "SUBMIT_DONE":
      return { ...state, submitting: false };
    default:
      return state;
  }
}

export function NewChatModal({
  openSignal,
  onCreated,
  onError,
  onClearError,
}) {
  const [modal, dispatch] = useReducer(modalReducer, initialModalState);
  const users = useUserSearch(modal.isOpen, modal.search, onError);

  useEffect(() => {
    if (!openSignal) return;
    onClearError();
    dispatch({ type: "OPEN", isGroup: openSignal.isGroup });
  }, [openSignal, onClearError]);

  if (!modal.isOpen) return null;

  async function handleStartDirect(recipientId) {
    if (modal.submitting) return;
    dispatch({ type: "SUBMIT_START" });
    onClearError();
    try {
      const data = await apiRequest("/conversations/direct", {
        method: "POST",
        body: { recipientId },
      });
      await onCreated(data.conversation.id);
      dispatch({ type: "CLOSE" });
    } catch (err) {
      onError(err?.message || "Could not start conversation.");
      dispatch({ type: "SUBMIT_DONE" });
    }
  }

  async function handleCreateGroup(event) {
    event.preventDefault();
    if (!modal.groupName.trim() || modal.selectedIds.length === 0 || modal.submitting) {
      return;
    }

    dispatch({ type: "SUBMIT_START" });
    onClearError();
    try {
      const data = await apiRequest("/conversations/group", {
        method: "POST",
        body: {
          name: modal.groupName.trim(),
          participantIds: modal.selectedIds,
        },
      });
      await onCreated(data.conversation.id);
      dispatch({ type: "CLOSE" });
    } catch (err) {
      onError(err?.message || "Could not create group.");
      dispatch({ type: "SUBMIT_DONE" });
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={() => dispatch({ type: "CLOSE" })}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{modal.isGroup ? "New Group Chat" : "New Direct Message"}</h3>
          <button
            type="button"
            onClick={() => dispatch({ type: "CLOSE" })}
          >
            Close
          </button>
        </div>

        {modal.isGroup && (
          <input
            type="text"
            value={modal.groupName}
            onChange={(e) =>
              dispatch({ type: "SET_GROUP_NAME", value: e.target.value })
            }
            placeholder="Group name (required)"
            className="modal-input"
          />
        )}

        <input
          type="text"
          value={modal.search}
          onChange={(e) =>
            dispatch({ type: "SET_SEARCH", value: e.target.value })
          }
          placeholder="Search users by name or username..."
          className="modal-input"
        />

        <ul className="user-picker-list">
          {users.map((u) => {
            const checked = modal.selectedIds.includes(u.id);
            return (
              <li key={u.id}>
                {modal.isGroup ? (
                  <label className="user-picker-row">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        dispatch({ type: "TOGGLE_USER", userId: u.id })
                      }
                    />
                    <span>
                      <strong>{u.display_name}</strong> (@{u.username})
                    </span>
                  </label>
                ) : (
                  <button
                    type="button"
                    className="user-picker-btn"
                    disabled={modal.submitting}
                    onClick={() => handleStartDirect(u.id)}
                  >
                    <strong>{u.display_name}</strong>
                    <span>@{u.username}</span>
                  </button>
                )}
              </li>
            );
          })}
          {users.length === 0 && (
            <li className="sidebar-empty">No matching users found.</li>
          )}
        </ul>

        {modal.isGroup && (
          <button
            type="button"
            className="auth-submit"
            disabled={
              modal.submitting ||
              !modal.groupName.trim() ||
              modal.selectedIds.length === 0
            }
            onClick={handleCreateGroup}
          >
            {modal.submitting
              ? "Creating Group..."
              : `Create Group (${modal.selectedIds.length} selected)`}
          </button>
        )}
      </div>
    </div>
  );
}