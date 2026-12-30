
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  getRoomHistoryApi,
  deleteMessageApi,
  uploadFileApi,
  downloadFileApi,
  getActiveUsersApi,
  getRoomUsersApi,
  leaveRoomApi,
  transferAdminApi,
  endRoomApi,
  removeUserApi,
  changeRoomTypeApi,changeChatTypeApi
} from "../api/roomApi";
import { getMyDetailsApi } from "../api/roomApi";

import { connectWebSocket } from "../api/websocket";
import ScreenShare from "../components/ScreenShare";
import { Download } from "lucide-react";
import { Copy, Check, Trash2, MessageCircleOff, MessageCircle, LogOut } from "lucide-react";
import MessageContent from "../components/MessageContent";
const API_URL = "http://192.168.0.112:8000";

const normalizeRole = (role) =>
  String(role || "user").trim().toLowerCase();

const getActualFileId = (item) => {
  if (item === null || item === undefined) return "";

  if (typeof item === "string" || typeof item === "number") {
    return String(item).trim();
  }

  if (typeof item !== "object") return "";

  const nestedFile =
    item.file && typeof item.file === "object" ? item.file : null;

  const candidates = [
    item.file_id,
    item.fileId,
    item.id,
    item._id,
    nestedFile?.file_id,
    nestedFile?.fileId,
    nestedFile?.id,
    nestedFile?._id,
  ];

  for (const candidate of candidates) {
    if (
      (typeof candidate === "string" || typeof candidate === "number") &&
      String(candidate).trim()
    ) {
      return String(candidate).trim();
    }
  }

  return "";
};

const getActualFilename = (item, fallback = "Shared file") => {
  if (!item || typeof item !== "object") return fallback;

  const nestedFile =
    item.file && typeof item.file === "object" ? item.file : null;

  const candidates = [
    item.filename,
    item.file_name,
    item.original_filename,
    item.original_name,
    item.fileName,
    item.name,
    nestedFile?.filename,
    nestedFile?.file_name,
    nestedFile?.original_filename,
    nestedFile?.original_name,
    nestedFile?.fileName,
    nestedFile?.name,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  return fallback;
};

const getChatEnabledStatus = (payload) => {
  for (const key of ["enabled", "chat_type", "chat_enabled"]) {
    if (typeof payload?.[key] === "boolean") {
      return payload[key];
    }
  }

  return null;
};

const normalizeActiveUsers = (payload) => {
  if (!payload || typeof payload !== "object") return null;

  const users = Array.isArray(payload)
    ? payload
    : Array.isArray(payload.users)
      ? payload.users
      : Array.isArray(payload.active_users)
        ? payload.active_users
        : payload.data && payload.data !== payload
          ? normalizeActiveUsers(payload.data)
          : null;

  if (!users) return null;

  return Array.from(
    new Map(
      users
        .filter((user) => {
          const name = user?.user_name || user?.username;
          return typeof name === "string" && name.trim();
        })
        .map((user) => {
          const name = (user.user_name || user.username).trim();
          const key = user.session_token
            ? `token:${user.session_token}`
            : `name:${name}`;

          return [key, user];
        })
    ).values()
  );
};



const getErrorMessage = (err, fallback) => {
  const responseError =
    err?.response?.data?.detail ??
    err?.response?.data?.message ??
    err?.message;

  if (typeof responseError === "string" && responseError.trim()) {
    return responseError;
  }

  if (Array.isArray(responseError)) {
    const messages = responseError
      .map((item) => {
        if (typeof item === "string") return item;
        if (typeof item?.msg === "string") {
          const location = Array.isArray(item.loc)
            ? item.loc.join(".")
            : "";
          return location ? `${location}: ${item.msg}` : item.msg;
        }
        return JSON.stringify(item);
      })
      .filter(Boolean);

    if (messages.length) return messages.join("; ");
  } else if (responseError && typeof responseError === "object") {
    if (typeof responseError.msg === "string") return responseError.msg;
    return JSON.stringify(responseError);
  }

  return fallback;
};

const ChatRoom = () => {
  const { roomId: routeRoomId } = useParams();
  const navigate = useNavigate();

  const roomId =
    routeRoomId || sessionStorage.getItem("room_id") || "";

  const sessionToken = sessionStorage.getItem("session_token");
  const userName = sessionStorage.getItem("user_name") || "Guest";
  const validRoomId = Boolean(roomId.trim());

  // Chat state
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  // File preview state
  const [pendingFiles, setPendingFiles] = useState([]);
  const [pendingMessage, setPendingMessage] = useState("");
  const [previewUrls, setPreviewUrls] = useState([]);

  // Active users and WebSocket
  const [activeUsers, setActiveUsers] = useState([]);
  const activeUsersCount = activeUsers.length;


const [isRoomOpen, setIsRoomOpen] = useState(true);
const [isChangingRoomStatus, setIsChangingRoomStatus] = useState(false);

const [isChatEnabled, setIsChatEnabled] = useState(true);
const [isChangingChatStatus, setIsChangingChatStatus] = useState(false);

  const [kickingUser, setKickingUser] = useState("");
  const [webSocket, setWebSocket] = useState(null);

  // Admin transfer and leave state
  const [currentRole, setCurrentRole] = useState(() =>
    normalizeRole(sessionStorage.getItem("user_type"))
  );
  const canSendMessages =
    isChatEnabled || currentRole === "admin";
  console.log({
    isChatEnabled,
    currentRole,
    canSendMessages,
  });
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const [roomUsers, setRoomUsers] = useState([]);
  const [selectedAdmin, setSelectedAdmin] = useState("");
  const [roomActionLoading, setRoomActionLoading] = useState(false);
  const [roomActionError, setRoomActionError] = useState("");

  // Refs
  const socketRef = useRef(null);
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const actionLockRef = useRef(false);
  const seenMessageIdsRef = useRef(new Set());
  const sentFileNamesRef = useRef(new Map());
  const notificationMessageKeysRef = useRef(new Map());
  const activeNotificationsRef = useRef(new Map());
  const [copiedMessageId, setCopiedMessageId] = React.useState(null);

  useEffect(
    () => () => {
      notificationMessageKeysRef.current.forEach((timeoutId) =>
        window.clearTimeout(timeoutId)
      );
      notificationMessageKeysRef.current.clear();
      activeNotificationsRef.current.forEach(({ notification, timeoutId }) => {
        window.clearTimeout(timeoutId);
        notification.close();
      });
      activeNotificationsRef.current.clear();
    },
    []
  );

  useEffect(() => {
    if (!("Notification" in window)) {
      console.error("Browser notifications are not supported.");
      return undefined;
    }

    if (!window.isSecureContext) {
      console.error(
        "Browser notifications require HTTPS or localhost."
      );
      return undefined;
    }

    if (window.Notification.permission === "denied") {
      console.warn(
        "Notifications are blocked for this site. Allow them in browser site settings."
      );
      return undefined;
    }

    if (window.Notification.permission !== "default") {
      return undefined;
    }

    let permissionRequested = false;
    const requestPermissionFromInteraction = () => {
      if (permissionRequested) return;
      permissionRequested = true;
      document.removeEventListener(
        "pointerdown",
        requestPermissionFromInteraction
      );
      document.removeEventListener(
        "keydown",
        requestPermissionFromInteraction
      );

      window.Notification.requestPermission()
        .then((permission) => {
          if (permission !== "granted") {
            console.warn(
              "Notifications were not allowed. Allow them in browser site settings."
            );
          }
        })
        .catch((error) => {
          console.error("Could not request notification permission:", error);
        });
    };

    document.addEventListener(
      "pointerdown",
      requestPermissionFromInteraction
    );
    document.addEventListener("keydown", requestPermissionFromInteraction);

    return () => {
      document.removeEventListener(
        "pointerdown",
        requestPermissionFromInteraction
      );
      document.removeEventListener(
        "keydown",
        requestPermissionFromInteraction
      );
    };
  }, []);

  const updateCurrentRole = (roleValue) => {
  if (!roleValue) return;

  const role = normalizeRole(roleValue);

  setCurrentRole(role);
  sessionStorage.setItem("user_type", role);
};




const handleCopyMessage = async (item) => {
  try {
    await navigator.clipboard.writeText(
      typeof item.content === "string"
        ? item.content
        : String(item.message ?? item.text ?? "")
    );

    const id = item._id ?? item.message_id;
    setCopiedMessageId(id);

    window.setTimeout(() => setCopiedMessageId(null), 1500);
  } catch (error) {
    console.error("Could not copy message:", error);
  }
};

  // =====================================================
  // FILE URL
  // =====================================================

  const getFileUrl = useCallback(
    (fileId) => {
      const normalizedFileId = getActualFileId(fileId);
      if (!normalizedFileId || !sessionToken) return "";

      return `${API_URL}/file/${encodeURIComponent(
        normalizedFileId
      )}?session_token=${encodeURIComponent(sessionToken)}`;
    },
    [sessionToken]
  );

  useEffect(() => {
    if (!validRoomId || !sessionToken) return undefined;

    let isActive = true;

    const refreshActiveUsers = async () => {
      try {
        const response = await getActiveUsersApi(sessionToken);
        const users = normalizeActiveUsers(response.data);

        if (isActive && users) {
          setActiveUsers(users);
        }
      } catch (err) {
        if (isActive) {
          console.error("Failed to load active users:", err);
        }
      }
    };

    refreshActiveUsers();
    const interval = setInterval(refreshActiveUsers, 2000);

    return () => {
      isActive = false;
      clearInterval(interval);
    };
  }, [sessionToken, validRoomId]);

  // =====================================================
  // FILE PREVIEW URL
  // =====================================================

  useEffect(() => {
    if (pendingFiles.length === 0) {
      setPreviewUrls([]);
      return undefined;
    }

    const urls = pendingFiles.map((file) =>
      file.type.startsWith("image/") || file.type.startsWith("video/")
        ? URL.createObjectURL(file)
        : ""
    );
    setPreviewUrls(urls);

    return () => urls.forEach((url) => {
      if (url) URL.revokeObjectURL(url);
    });
  }, [pendingFiles]);

  // =====================================================
  // LOAD MESSAGE HISTORY
  // =====================================================

  useEffect(() => {
    let cancelled = false;

    const loadHistory = async () => {
      if (!validRoomId || !sessionToken) {
        setError(
          !validRoomId
            ? "Please enter a valid room ID."
            : "Session token is missing. Please join the room again."
        );
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const response = await getRoomHistoryApi(roomId, sessionToken);
        const history =
          response.data?.messages ??
          response.data?.data ??
          [];

        if (!cancelled) {
          const loadedMessages = Array.isArray(history) ? history : [];
          seenMessageIdsRef.current = new Set(
            loadedMessages
              .map((item) => item._id ?? item.message_id)
              .filter((id) => id !== undefined && id !== null)
              .map(String)
          );
          setMessages(loadedMessages);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            getErrorMessage(
              err,
              "Unable to load previous messages."
            )
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadHistory();

    return () => {
      cancelled = true;
    };
  }, [roomId, sessionToken, validRoomId]);
useEffect(() => {
  if (!roomId || !sessionToken) return;

  let sessionInvalid = false;
  let interval;

  const checkCurrentRole = async () => {
    try {
      const data = await getMyDetailsApi(
        roomId,
        sessionToken
      );

      if (sessionInvalid) return;

      const userDetails = data.data ?? data;
      console.log("Current user details:", userDetails);

      if (userDetails.user_type) {
        updateCurrentRole(userDetails.user_type);
      }

      const chatEnabled = getChatEnabledStatus(userDetails);
      if (chatEnabled !== null) {
        setIsChatEnabled(chatEnabled);
      }

      // We will update the role after confirming
      // the exact response field from the backend.
    } catch (error) {
      if (error.response?.status === 401) {
        if (!sessionInvalid) {
          sessionInvalid = true;
          clearInterval(interval);
          clearSessionAndNavigate();
        }
        return;
      }

      console.error("Failed to get current role:", error);
    }
  };

  checkCurrentRole();

  interval = setInterval(() => {
    checkCurrentRole();
  }, 2000);

  return () => {
    sessionInvalid = true;
    clearInterval(interval);
  };
}, [roomId, sessionToken]);
  // =====================================================
  // WEBSOCKET
  // =====================================================

 
useEffect(() => {
  if (!validRoomId || !sessionToken) {
    setConnected(false);
    return undefined;
  }

  let isActive = true;
let ws;

  ws = connectWebSocket(sessionToken, (data) => {
      if (!isActive) return;
    if (!data || typeof data !== "object") return;

    console.log("📩 WebSocket event:", data);

    if (data.type === "connection") {
      setConnected(true);
      setError("");

      if (data.user_type || data.role) {
        updateCurrentRole(data.user_type || data.role);
      }

      return;
    }

   if (data.type === "active_users") {
  const users = normalizeActiveUsers(data);

  if (users) {
    setActiveUsers(users);
  }

  const me = users?.find(
    (user) =>
      user.session_token === sessionToken ||
      user.user_name === userName ||
      user.username === userName
  );

  if (me?.user_type || me?.role) {
    updateCurrentRole(me.user_type || me.role);
  }

  return;
}
   
// HANDLE CHAT OPEN/CLOSE STATUS
if (data.type === "chat_status") {
  const chatEnabled = getChatEnabledStatus(data);
  if (chatEnabled !== null) {
    setIsChatEnabled(chatEnabled);
  }

  return;
}
if (data.type === "chat_closed_error") {
  setIsChatEnabled(false);
  setMessage("");
  return;
}

if (data.type === "message") {
  console.log("WEBSOCKET MESSAGE:", data);
console.log("MESSAGE DATA:", data.data);
  const incoming = data.data ?? data.message_data;

  
  const messageObject =
    incoming && typeof incoming === "object"
      ? incoming
      : null;
console.log("Received message object:", messageObject);
  if (!messageObject) {
    console.log("Unexpected message event format:", data);
    return;
  }

  const receivedFileId = getActualFileId(messageObject);
  const rememberedFilename = receivedFileId
    ? sentFileNamesRef.current.get(String(receivedFileId))
    : null;
  const receivedFilename = getActualFilename(
    messageObject,
    rememberedFilename || ""
  );
  const normalizedMessageObject =
    receivedFileId && receivedFilename
      ? {
          ...messageObject,
          file_id: receivedFileId,
          filename: receivedFilename,
        }
      : messageObject;

  const incomingId =
    messageObject._id ?? messageObject.message_id;
  const incomingIdKey =
    incomingId === undefined || incomingId === null
      ? null
      : String(incomingId);

  if (
    incomingIdKey &&
    seenMessageIdsRef.current.has(incomingIdKey)
  ) {
    return;
  }

  if (incomingIdKey) {
    seenMessageIdsRef.current.add(incomingIdKey);
  }

  setMessages((previous) => {
    if (
      incomingId &&
      previous.some(
        (item) =>
          String(item._id ?? item.message_id) ===
          String(incomingId)
      )
    ) {
      return previous;
    }

    return [...previous, normalizedMessageObject];
  });

  const sender =
    normalizedMessageObject.user_name || normalizedMessageObject.username || "User";
  const senderName =
    typeof normalizedMessageObject.user_name === "string"
      ? normalizedMessageObject.user_name.trim()
      : typeof normalizedMessageObject.username === "string"
        ? normalizedMessageObject.username.trim()
        : "";
  const senderToken =
    normalizedMessageObject.session_token ?? normalizedMessageObject.sessionToken;
  const isOwnMessage =
    (senderToken && String(senderToken) === sessionToken) ||
    senderName.toLowerCase() === userName.trim().toLowerCase();
  if (
    senderName &&
    !isOwnMessage &&
    document.visibilityState === "hidden" &&
    "Notification" in window &&
    window.Notification.permission === "granted"
  ) {
    console.log("NOTIFICATION CONDITION REACHED");

    const fileName = getActualFilename(normalizedMessageObject, "");

    const notificationKey =
      incomingIdKey ||
      JSON.stringify([
        senderToken || senderName.toLowerCase(),
        messageObject.sent_at ||
          messageObject.created_at ||
          messageObject.timestamp ||
          "",
        getActualFileId(normalizedMessageObject),
        fileName,
        typeof messageObject.message === "string"
          ? messageObject.message
          : "",
      ]);

    const duplicateTimeoutId = window.setTimeout(() => {
      notificationMessageKeysRef.current.delete(notificationKey);
    }, 5000);
    notificationMessageKeysRef.current.set(
      notificationKey,
      duplicateTimeoutId
    );

    const messagePreview =
      typeof messageObject.message === "string"
        ? messageObject.message.trim()
        : "";
    const notificationBody = getActualFileId(normalizedMessageObject) || fileName
      ? fileName || "Sent a file"
      : messagePreview
        ? `${messagePreview.slice(0, 120)}${
            messagePreview.length > 120 ? "..." : ""
          }`
        : fileName || "Sent a message";

    try {
      const notification = new window.Notification(String(sender), {
        body: notificationBody,
        icon: "/quick-share-logo.png",
        tag: incomingIdKey || undefined,
      });
      const timeoutId = window.setTimeout(() => {
        notification.close();
        activeNotificationsRef.current.delete(notification);
      }, 5000);
      activeNotificationsRef.current.set(notification, {
        notification,
        timeoutId,
      });
    } catch (error) {
      console.error("Could not show message notification:", error);
    }
  }

  return;
}

    if (data.type === "message_deleted") {
      setMessages((previous) =>
        previous.filter(
          (item) =>
            String(item._id ?? item.message_id) !==
            String(data.message_id)
        )
      );

      return;
    }

    if (data.type === "delete_message_error") {
      setError(data.message || "Unable to delete message.");
      return;
    }
// HANDLE USER KICKED EVENT
if (data.type === "user_kicked") {
  const kickMessage =
    data.message ||
    "You have been removed from this room by the admin.";

  // Display notification
  window.alert(kickMessage);

  // Disconnect WebSocket
  ws?.close(4001, "Removed by admin");

  socketRef.current = null;
  setWebSocket(null);
  setConnected(false);

  // Clear room session
  sessionStorage.removeItem("room_id");
  sessionStorage.removeItem("session_token");
  sessionStorage.removeItem("user_name");
  sessionStorage.removeItem("user_type");

  // Return to home
  navigate("/", {
    state: { message: kickMessage },
  });

  return;
}
    if (data.type === "room_deleted") {
      setError("This room has been deleted.");

      ws?.close();
      socketRef.current = null;

      sessionStorage.removeItem("room_id");
      sessionStorage.removeItem("session_token");
      sessionStorage.removeItem("user_name");
      sessionStorage.removeItem("user_type");

      navigate("/", {
        state: { message: "This room has been deleted." },
      });
    }
  });

  if (!ws) {
    setConnected(false);
    setError("Unable to create WebSocket connection.");
    return undefined;
  }

  socketRef.current = ws;
  setWebSocket(ws);

ws.onopen = () => {
  console.log("WEBSOCKET OPENED:", ws.url);

  if (!isActive) return;

  setConnected(true);
  setError("");
};

ws.onerror = () => {
  if (!isActive) return;

  setConnected(false);
  setError("WebSocket connection error.");
};

ws.onclose = (event) => {
  console.log("WEBSOCKET CLOSED:", {
    code: event.code,
    reason: event.reason,
    wasClean: event.wasClean,
    isActive,
  });

  if (!isActive) return;

  setConnected(false);
};

  return () => {
  isActive = false;

  if (socketRef.current === ws) {
    socketRef.current = null;
  }

  if (ws && ws.readyState !== WebSocket.CLOSED) {
    ws.close(1000, "Component cleanup");
  }

  setWebSocket((current) =>
    current === ws ? null : current
  );
};}, [roomId, sessionToken, validRoomId, userName, navigate]);

  // =====================================================
  // AUTO-SCROLL
  // =====================================================

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages]);

  // =====================================================
  // SEND TEXT MESSAGE
  // =====================================================
const sendMessage = () => {
  const text = message;
  const ws = socketRef.current;

  if (!text.trim() || !canSendMessages) return;

  if (!validRoomId) {
    setError("Please enter a valid room ID.");
    return;
  }

  if (!ws || ws.readyState !== WebSocket.OPEN) {
    setError("WebSocket is not connected.");
    return;
  }

  ws.send(
    JSON.stringify({
      type: "message",
      message: text,
      file_id: null,
    })
  );

  setMessage("");
  setError("");
};
  const handleKeyDown = (event) => {
    if (!canSendMessages) {
      event.preventDefault();
      return;
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  // =====================================================
  // DELETE MESSAGE
  // =====================================================

  
const handleDeleteMessage = (messageId) => {
  const ws = socketRef.current;

  if (!messageId) {
    setError("Message ID is missing.");
    return;
  }

  if (!ws || ws.readyState !== WebSocket.OPEN) {
    setError("WebSocket is not connected.");
    return;
  }

  ws.send(
    JSON.stringify({
      type: "delete_message",
      message_id: messageId,
    })
  );

  setError("");
};


  // =====================================================
  // OPEN AND DOWNLOAD FILES
  // =====================================================

  const openFile = (fileId) => {
    const normalizedFileId = getActualFileId(fileId);
    const url = getFileUrl(normalizedFileId);

    if (!url) {
      setError("File URL or session token is missing.");
      return;
    }

    window.open(url, "_blank", "noopener,noreferrer");
  };

  const downloadFile = async (fileId, filename) => {
    const normalizedFileId = getActualFileId(fileId);

    if (!normalizedFileId || !sessionToken) {
      setError("File ID or session token is missing.");
      return;
    }

    let objectUrl = "";

    try {
      const response = await downloadFileApi(normalizedFileId, sessionToken);
      objectUrl = window.URL.createObjectURL(response.data);

      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename || "download";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setError(getErrorMessage(err, "Unable to download file."));
    } finally {
      if (objectUrl) {
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
    }
  };

  // =====================================================
  // FILE PICKER AND PREVIEW
  // =====================================================

  const openFilePicker = () => {
    if (!canSendMessages) return;

    if (!connected) {
      setError("WebSocket is not connected.");
      return;
    }

    if (!uploading) fileInputRef.current?.click();
  };

  const handleFileSelect = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";

    if (files.length === 0) return;

    if (!sessionToken || !validRoomId) {
      setError("Room ID or session token is missing.");
      return;
    }

    setPendingFiles((previous) => {
      const existingKeys = new Set(
        previous.map((file) =>
          `${file.name}-${file.size}-${file.lastModified}-${file.type}`
        )
      );

      return [
        ...previous,
        ...files.filter((file) => {
          const key = `${file.name}-${file.size}-${file.lastModified}-${file.type}`;
          if (existingKeys.has(key)) return false;
          existingKeys.add(key);
          return true;
        }),
      ];
    });
    setError("");
  };

  const removeSelectedFile = (index) => {
    if (uploading) return;

    setPendingFiles((previous) =>
      previous.filter((_, fileIndex) => fileIndex !== index)
    );
  };

  const cancelSelectedFiles = () => {
    if (uploading) return;

    setPendingFiles([]);
    setPendingMessage("");
    setError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // =====================================================
  // UPLOAD AND SEND FILE
  // =====================================================

  
const handleSendFile = async () => {
  if (pendingFiles.length === 0 || uploading || !canSendMessages) return;

  if (!sessionToken || !validRoomId) {
    setError("Room ID or session token is missing.");
    return;
  }

  const ws = socketRef.current;

  if (!ws || ws.readyState !== WebSocket.OPEN) {
    setError("WebSocket is not connected.");
    return;
  }

  try {
    setUploading(true);
    setError("");

    const caption = pendingMessage.trim();

    for (let index = 0; index < pendingFiles.length; index += 1) {
      const fileBeingSent = pendingFiles[index];
      const response = await uploadFileApi(
        roomId,
        sessionToken,
        fileBeingSent
      );
      console.log("FILE UPLOAD RESPONSE:", response.data);

      const uploaded = response.data?.data ?? response.data;
      const fileId = getActualFileId(uploaded);

      if (!fileId) {
        throw new Error("Backend did not return file_id.");
      }

      const sentFilename = getActualFilename(uploaded, fileBeingSent.name);
      sentFileNamesRef.current.set(String(fileId), sentFilename);

      ws.send(
        JSON.stringify({
          type: "message",
          message: index === 0 ? caption : "",
          file_id: fileId,
          filename: sentFilename,
          content_type: fileBeingSent.type,
          size: fileBeingSent.size,
        })
      );
    }

    setPendingFiles([]);
    setPendingMessage("");
    setError("");
  } catch (err) {
    setError(getErrorMessage(err, "File upload failed."));
  } finally {
    setUploading(false);
  }
};

  // =====================================================
  // SESSION CLEANUP AND LEAVE API
  // =====================================================

  const clearSessionAndNavigate = () => {
    socketRef.current?.close();
    socketRef.current = null;

    sessionStorage.removeItem("room_id");
    sessionStorage.removeItem("session_token");
    sessionStorage.removeItem("user_name");
    sessionStorage.removeItem("user_type");

    navigate("/");
  };
 


const handleKickUser = async (targetUser) => {
  // Only admin can kick users
  if (currentRole !== "admin") {
    setRoomActionError("Only the admin can remove users.");
    return;
  }

  const targetName =
    targetUser.user_name || targetUser.username;

  // Validate required information
  if (!targetName || !sessionToken || !validRoomId) {
    setRoomActionError("Missing user or room information.");
    return;
  }

  // Prevent admin from kicking themselves
  if (
    targetUser.session_token === sessionToken ||
    targetName === userName
  ) {
    setRoomActionError("You cannot kick yourself.");
    return;
  }

  // Prevent multiple kick requests
  if (kickingUser) return;

  const confirmed = window.confirm(
    `Are you sure you want to remove ${targetName} from this room?`
  );

  if (!confirmed) return;

  try {
    setKickingUser(targetName);
    setRoomActionError("");

    // Call backend Remove User API
    await removeUserApi(
      roomId,
      sessionToken,
      targetName
    );

    // Update active users list
    const updatedUsers = activeUsers.filter(
      (user) =>
        (user.user_name || user.username) !== targetName
    );

    setActiveUsers(updatedUsers);

    setRoomActionError("");

  } catch (err) {
    console.error(
      "Kick user failed:",
      err.response?.data || err
    );

    setRoomActionError(
      getErrorMessage(
        err,
        `Unable to remove ${targetName}.`
      )
    );

  } finally {
    setKickingUser("");
  }
};


const handleEndRoom = async () => {
  if (actionLockRef.current) return;

  if (currentRole !== "admin") {
    setRoomActionError("Only the admin can end this room.");
    return;
  }

  if (!sessionToken || !validRoomId) {
    setRoomActionError("Room ID or session token is missing.");
    return;
  }

  const confirmed = window.confirm(
    "End this room for everyone? All messages and uploaded files in this room will be deleted. This cannot be undone."
  );

  if (!confirmed) return;

  actionLockRef.current = true;
  setRoomActionLoading(true);
  setRoomActionError("");

  try {
    await endRoomApi(roomId, sessionToken);
    clearSessionAndNavigate();
  } catch (err) {
    setRoomActionError(
      getErrorMessage(err, "Unable to end the room.")
    );
  } finally {
    actionLockRef.current = false;
    setRoomActionLoading(false);
  }
};


  // This function calls the backend first. It does not clear
  // the local session unless the backend confirms success.
  const leaveAfterAuthorization = async () => {
    await leaveRoomApi(roomId, sessionToken);
    clearSessionAndNavigate();
  };

  // =====================================================
  // LEAVE ROOM
  // =====================================================

  
const handleLeaveClick = async () => {
  if (actionLockRef.current) return;

  if (!sessionToken || !validRoomId) {
    setRoomActionError("Room ID or session token is missing.");
    return;
  }

  actionLockRef.current = true;
  setRoomActionLoading(true);
  setRoomActionError("");

  try {
    const me = activeUsers.find(
      (user) =>
        user.session_token === sessionToken ||
        user.user_name === userName
    );

    const role = normalizeRole(
      me?.user_type || me?.role || currentRole
    );

    // Regular users can leave directly.
    if (role !== "admin") {
      await leaveAfterAuthorization();
      return;
    }

    // Fetch the members of this room.
    const response = await getRoomUsersApi(roomId, sessionToken);
   
    const payload = response.data?.data ?? response.data;

    const users = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.users)
        ? payload.users
        : Array.isArray(payload?.members)
          ? payload.members
          : [];

    console.log("Room users API response:", response.data);

    // Identify eligible members using usernames only.
    const eligibleUsers = users.filter((user) => {
      const memberName = (
        user.user_name || user.username || ""
      ).trim();

      const memberRole = normalizeRole(
        user.user_type || user.role
      );

      return (
        memberName !== "" &&
        memberName !== userName &&
        memberRole !== "admin" &&
        !user.left_at
      );
    });

    console.log("Eligible transfer members:", eligibleUsers);

    setRoomUsers(eligibleUsers);
    setSelectedAdmin("");
    setRoomActionError("");
    setShowLeaveDialog(true);

    if (eligibleUsers.length === 0) {
      setRoomActionError(
        "No eligible members found in this room."
      );
    }
  } catch (err) {
    console.error(
      "Could not prepare room leave:",
      err.response?.data || err
    );

    setRoomActionError(
      getErrorMessage(
        err,
        "Could not load room members. Please try again."
      )
    );
  } finally {
    actionLockRef.current = false;
    setRoomActionLoading(false);
  }
};

  // =====================================================
  // TRANSFER ADMIN, THEN LEAVE
  // =====================================================

  
const handleTransferAndLeave = async () => {
  if (actionLockRef.current) return;

  if (!sessionToken || !validRoomId) {
    setRoomActionError("Room ID or session token is missing.");
    return;
  }

  if (!selectedAdmin) {
    setRoomActionError("Please select a member to become admin.");
    return;
  }

  // selectedAdmin now contains the username.
  const selectedUser = roomUsers.find(
    (user) =>
      (user.user_name || user.username) === selectedAdmin
  );

  if (!selectedUser) {
    setRoomActionError(
      "The selected member is no longer available. Please reopen the dialog."
    );
    return;
  }

  const selectedUsername =
    selectedUser.user_name || selectedUser.username;

  const confirmed = window.confirm(
    `Transfer admin privileges to ${selectedUsername} and leave this room?`
  );

  if (!confirmed) return;

  actionLockRef.current = true;
  setRoomActionLoading(true);
  setRoomActionError("");

  try {
    // Send the selected username, not the member's session token.
    await transferAdminApi(
      roomId,
      sessionToken,
      selectedUsername
    );

    setCurrentRole("user");
    sessionStorage.setItem("user_type", "user");

    // updateCurrentRole("user");

    setActiveUsers((previous) =>
      previous.map((user) =>
        user.session_token === sessionToken ||
        user.user_name === userName
          ? {
              ...user,
              user_type: "user",
              role: "user",
            }
          : user
      )
    );

    setShowLeaveDialog(false);

    try {
      await leaveRoomApi(roomId, sessionToken);
      clearSessionAndNavigate();
    } catch (leaveError) {
      console.error(
        "Admin transferred, but leaving failed:",
        leaveError.response?.data || leaveError
      );

      setRoomActionError(
        `Admin transfer succeeded, but leaving failed: ${getErrorMessage(
          leaveError,
          "Unknown error."
        )} Click Leave again to try leaving.`
      );
    }
  } catch (err) {
    console.error(
      "Admin transfer failed:",
      err.response?.data || err
    );

    setRoomActionError(
      getErrorMessage(err, "Admin transfer failed.")
    );
  } finally {
    actionLockRef.current = false;
    setRoomActionLoading(false);
  }
};

const handleRoomStatusChange = async () => {
  if (currentRole !== "admin") {
    return;
  }

  const newType = !isRoomOpen;

  try {
    setIsChangingRoomStatus(true);

    await changeRoomTypeApi(
      roomId,
      sessionToken,
      newType
    );

    setIsRoomOpen(newType);
  } catch (error) {
    console.error("Room status change failed:", error);
    alert("Failed to change room status");
  } finally {
    setIsChangingRoomStatus(false);
  }
};



const handleChatStatusChange = async () => {
  if (currentRole !== "admin") return;

  try {
    setIsChangingChatStatus(true);

    const newChatStatus = !isChatEnabled;

    const response = await changeChatTypeApi(
      roomId,
      sessionToken,
      newChatStatus
    );

    setIsChatEnabled(
      getChatEnabledStatus(response) ?? newChatStatus
    );

  } catch (error) {
    console.error("Chat status change error:", error);
    alert("Failed to change chat status.");
  } finally {
    setIsChangingChatStatus(false);
  }
};


  // =====================================================
  // FORMAT MESSAGE TIME
  // =====================================================

  const formatMessageTime = (value) => {
    if (!value) return "";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
  };

  // =====================================================
  // RENDER SHARED FILE
  // =====================================================

  const renderFileContent = (item) => {
    const fileId = getActualFileId(item);
    const fileUrl = getFileUrl(fileId);
    const contentType = item.content_type || item.file_content_type || "";
    const rememberedFilename = fileId
      ? sentFileNamesRef.current.get(String(fileId))
      : null;
    const filename = getActualFilename(item, rememberedFilename || "Shared file");

    if (contentType.startsWith("image/")) {
      return (
        <div className="media-message">
          {fileUrl ? (
            <a href={fileUrl} target="_blank" rel="noreferrer">
              <img
                src={fileUrl}
                alt={filename}
                className="shared-image"
                loading="lazy"
              />
            </a>
          ) : (
            <div className="file-message">
              Image URL unavailable.
            </div>
          )}

          <div className="media-file-name">{filename}</div>
        </div>
      );
    }

    if (contentType.startsWith("video/")) {
      return (
        <div className="media-message">
          <video
            className="shared-video"
            controls
            preload="metadata"
          >
            <source src={fileUrl} type={contentType} />
            Your browser does not support video playback.
          </video>

          <div className="media-file-name">{filename}</div>
        </div>
      );
    }

    return (
      <div className="file-message">
        <div className="file-icon">📎</div>

        <div className="file-details">
          <strong>{filename}</strong>

          <span>
            {contentType || "Shared file"}
            {item.size
              ? ` · ${(item.size / 1024).toFixed(1)} KB`
              : ""}
          </span>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginTop: 7,
            }}
          >
            <button
              type="button"
              onClick={() => openFile(fileId)}
            >
              Open File
            </button>

            <button
              type="button"
              onClick={() => downloadFile(fileId, filename)}
              title="Download file"
              aria-label="Download file"
            >
              <Download size={17} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // =====================================================
  // RENDER SELECTED FILE PREVIEW
  // =====================================================

  const renderSelectedFilePreview = () => {
    if (pendingFiles.length === 0) return null;

    return (
      <div className="selected-file-preview">
        <div className="selected-file-list">
          {pendingFiles.map((file, index) => {
            const isImage = file.type.startsWith("image/");
            const isVideo = file.type.startsWith("video/");
            const previewUrl = previewUrls[index];

            return (
              <div className="selected-file-item" key={`${file.name}-${file.size}-${file.lastModified}-${index}`}>
                {isImage && previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={file.name}
                    className="selected-file-thumbnail"
                  />
                ) : isVideo && previewUrl ? (
                  <video
                    src={previewUrl}
                    controls
                    className="selected-file-thumbnail"
                  />
                ) : (
                  <div className="selected-file-icon">📎</div>
                )}

                <div className="selected-file-details">
                  <strong>{file.name}</strong>
                  <span>
                    {file.type || "File"} · { (file.size / 1024).toFixed(1)} KB
                  </span>
                </div>

                <button
                  type="button"
                  className="remove-selected-file-button"
                  onClick={() => removeSelectedFile(index)}
                  disabled={uploading}
                  aria-label={`Remove ${file.name}`}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>

        <div className="selected-file-actions">
          <textarea
            className={`file-caption-input${canSendMessages ? "" : " disable"}`}
            placeholder="Write a message with these files..."
            value={pendingMessage}
            onChange={(event) => setPendingMessage(event.target.value)}
            rows={2}
            disabled={uploading || !canSendMessages}
          />

          <button
            type="button"
            className="cancel-file-button"
            onClick={cancelSelectedFiles}
            disabled={uploading}
          >
            Cancel
          </button>

          <button
            type="button"
            className="send-file-button"
            onClick={handleSendFile}
            disabled={uploading || !connected || !canSendMessages}
          >
            {uploading
              ? `Uploading ${pendingFiles.length} file${pendingFiles.length === 1 ? "" : "s"}...`
              : `Send ${pendingFiles.length} file${pendingFiles.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    );
  };

  // =====================================================
  // UI
  // =====================================================

  return (
    <div className="chat-page">
      <header className="chat-header">
        <div className="chat-brand">
          <div className="chat-logo">
            <span>Q</span>
            <span className="chat-logo-bolt">⚡</span>
            <span>S</span>
          </div>

          <div>
            <div className="chat-brand-name">Quick Share</div>

            <div className="chat-room-label chat-room-id-label">
              ROOM · {roomId || "No room ID"}
            </div>

            
<div className="chat-room-label active-users-label">
  Active users ({activeUsersCount})
</div>

<div className="active-users-list">
  {activeUsers.map((user, index) => {
    const name = user.user_name || user.username;
    const userRole = normalizeRole(
  user.user_type || user.role
);
    const isMe =
      user.session_token === sessionToken ||
      name === userName;

    if (!name) return null;

    return (
      <div
        key={
  user.session_token ||
  user.user_id ||
  user.id ||
  name
}
        className="active-user-item"
      >
        <span>
  {name}
  {userRole === "admin" ? " (Admin)" : ""}
</span>

        {currentRole === "admin" && !isMe && (
          <button
            type="button"
            className="kick-user-button"
            onClick={() => handleKickUser(user)}
            disabled={Boolean(kickingUser)}
          >
            {kickingUser === name ? "Removing..." : "Kick"}
          </button>
        )}
      </div>
    );
  })}
</div>

          </div>
        </div>

        <div className="chat-header-actions">
          <div className="chat-user-info">
            <div className="chat-user-name">
              {userName}
              {currentRole === "admin" ? " (Admin)" : ""}
            </div>

            <div
              className={
                connected ? "status-online" : "status-offline"
              }
            >
              {connected ? "● Connected" : "● Disconnected"}
            </div>
          </div>

       {currentRole === "admin" && (
  <button
    type="button"
    className="room-status-btn"
    onClick={handleRoomStatusChange}
    disabled={isChangingRoomStatus}
    title={isRoomOpen ? "Make room private" : "Make room public"}
  >
    {isChangingRoomStatus
      ? "Updating..."
      : isRoomOpen
        ? "Public"
        : "Private"}
  </button>
)}
{currentRole === "admin" && (
  <button
    type="button"
    className={`chat-status-btn${isChatEnabled ? "" : " disable"}`}
    onClick={handleChatStatusChange}
    disabled={isChangingChatStatus || !connected}
    title={isChangingChatStatus ? "Updating chat status" : isChatEnabled ? "Close chat" : "Open chat"}
    aria-label={isChangingChatStatus ? "Updating chat status" : isChatEnabled ? "Close chat" : "Open chat"}
  >
    {isChangingChatStatus ? (
      <span className="chat-status-spinner" aria-hidden="true" />
    ) : isChatEnabled ? (
      <MessageCircleOff size={22} aria-hidden="true" />
    ) : (
      <MessageCircle size={22} aria-hidden="true" />
    )}
  </button>
)}

      
{currentRole === "admin" && (
  <button
    type="button"
    className="end-room-button"
    onClick={handleEndRoom}
    disabled={roomActionLoading}
    title="End room"
    aria-label="End room"
  >
    <LogOut size={22} aria-hidden="true" />
  </button>
)}

<button
  className="exit-button"
  type="button"
  onClick={handleLeaveClick}
  disabled={roomActionLoading}
>
  {roomActionLoading ? "Please wait..." : "Leave Room"}
</button>
        </div>
      </header>

      <ScreenShare socket={webSocket} userName={userName} />

      <main className="chat-main">
        {error && <div className="chat-error">{error}</div>}

        {roomActionError && (
          <div className="chat-error" role="alert">
            {roomActionError}
          </div>
        )}



        <div className="messages-container">
          {loading ? (
            <div className="chat-empty-state">
              <div className="loading-spinner" />
              <h2>Loading messages...</h2>
            </div>
          ) : messages.length === 0 ? (
            <div className="chat-empty-state">
              <div className="empty-chat-icon">💬</div>
              <h2>No messages yet</h2>
              <p>Start the conversation!</p>
            </div>
          ) : (
           <div className="messages-list">
  {messages.map((item, index) => {
    const messageUser =
      item.user_name || item.username || "User";

    const isMine = messageUser === userName;

    const canDelete =
      isMine || currentRole === "admin";

    const messageTime = formatMessageTime(
      item.sent_at || item.created_at
    );

    const hasFile = Boolean(getActualFileId(item));
                return (
                  <div
                    key={
                      item._id ||
                      `${
                        item.sent_at || item.created_at || "message"
                      }-${index}`
                    }
                    className={`message-row ${
                      isMine
                        ? "message-row-mine"
                        : "message-row-other"
                    }`}
                  >
                    {!isMine && (
                      <div className="message-avatar other-avatar">
                        {messageUser.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div
                      className={`message-wrapper ${
                        isMine ? "mine-wrapper" : "other-wrapper"
                      }`}
                    >
                      <div
                        className={`message-sender ${
                          isMine ? "mine-sender" : "other-sender"
                        }`}
                      >
                        {isMine ? "You" : messageUser}
                      </div>

                      <div
                        className={`message-bubble ${
                          isMine ? "mine-bubble" : "other-bubble"
                        }`}
                      >
                        {hasFile && renderFileContent(item)}

                      {item.message && (
  <div
    className={`message-text ${
      hasFile ? "file-caption" : ""
    }`}
  >
    <MessageContent content={item.message} />
  </div>
)}
                        <div className="message-meta">
                          <span>{messageTime}</span>

                          {isMine && (
                            <span className="message-check">✓✓</span>
                          )}
  <button
  type="button"
  className="message-action-button"
  onClick={() => handleCopyMessage(item)}
  title={copiedMessageId === (item._id ?? item.message_id)
    ? "Copied!"
    : "Copy message"}
  aria-label="Copy message"
>
  {copiedMessageId === (item._id ?? item.message_id)
    ? <Check size={15} />
    : <Copy size={15} />}
</button>
                        {canDelete && (item._id || item.message_id) && (
  <button
  type="button"
  className="message-delete-button"
  onClick={() =>
    handleDeleteMessage(item._id ?? item.message_id)
  }
  title="Delete message"
  aria-label="Delete message"
>
  <Trash2 size={15} />
</button>

)}
                        </div>
                      
                      </div>
                    </div>

                    {isMine && (
                      <div className="message-avatar my-avatar">
                        {userName.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </main>

      <div className={`message-composer ${!canSendMessages ? "chat-disabled" : ""}`}>
        {renderSelectedFilePreview()}

        <div className="composer-inner">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className={`file-input${canSendMessages ? "" : " disable"}`}
            hidden
            disabled={!canSendMessages}
            onChange={handleFileSelect}
          />

          <button
            type="button"
            className={`composer-icon-button${canSendMessages ? "" : " disable"}`}
            onClick={openFilePicker}
            disabled={!connected || uploading || !canSendMessages}
            title="Attach file"
          >
            📎
          </button>

<textarea
  className={`message-input${canSendMessages ? "" : " disable"}`}
  placeholder={
    !connected
      ? "Connecting..."
      : !canSendMessages
      ? "Chat is closed by admin"
      : "Type a message..."
  }
  value={message}
  onChange={(event) => {
    if (canSendMessages) setMessage(event.target.value);
  }}
  onKeyDown={handleKeyDown}
  disabled={!connected || !canSendMessages}
  rows={1}
/>


          <button
            type="button"
            className={`send-button${canSendMessages ? "" : " disable"}`}
            onClick={sendMessage}
            disabled={!connected || !canSendMessages || !message.trim()}
            title="Send message"
          >
            ➤
          </button>
        </div>
      </div>

      {/* ADMIN TRANSFER DIALOG */}
      {showLeaveDialog && (
        <div
          className="admin-transfer-overlay"
          onClick={(event) => {
            if (
              event.target === event.currentTarget &&
              !roomActionLoading
            ) {
              setShowLeaveDialog(false);
              setRoomActionError("");
            }
          }}
        >
          <div
            className="admin-transfer-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="transfer-modal-title"
          >
            <h2 id="transfer-modal-title">
              Transfer admin and leave?
            </h2>

            <p>
              Select a room member to become the new admin before
              you leave.
            </p>

            {roomUsers.length > 0 ? (
              <>
                <label htmlFor="new-admin">
                  Choose new admin
                </label>

               
<select
  id="new-admin"
  value={selectedAdmin}
  onChange={(event) => setSelectedAdmin(event.target.value)}
  disabled={roomActionLoading}
>
  <option value="">Select a member</option>

  {roomUsers.map((user) => {
    const username = user.user_name || user.username;

    return (
      <option key={username} value={username}>
        {username}
      </option>
    );
  })}
</select>
              </>
            ) : (
              <p className="admin-transfer-error" role="alert">
                No eligible members were returned by the server.
                Check the room-users API response.
              </p>
            )}

            {roomActionError && (
              <p className="admin-transfer-error" role="alert">
                {roomActionError}
              </p>
            )}

            <div className="admin-transfer-actions">
              <button
                type="button"
                className="admin-transfer-cancel"
                onClick={() => {
                  setShowLeaveDialog(false);
                  setRoomActionError("");
                }}
                disabled={roomActionLoading}
              >
                Cancel
              </button>

              <button
                type="button"
                className="admin-transfer-confirm"
                onClick={handleTransferAndLeave}
                disabled={
                  roomActionLoading ||
                  !selectedAdmin ||
                  roomUsers.length === 0
                }
              >
                {roomActionLoading
                  ? "Please wait..."
                  : "Transfer Admin & Leave"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatRoom;
