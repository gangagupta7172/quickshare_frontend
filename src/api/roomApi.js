
import axios from "axios";
const API_URL = "http://192.168.0.112:8000";

// =========================================================
// CREATE ROOM
// =========================================================
export const createRoomApi = async (roomId) => {
  return axios.post(`${API_URL}/room`, {
    room_id: roomId,
    action: "create",
  });
};

// =========================================================
// JOIN ROOM
// =========================================================
export const joinRoomApi = async (roomId) => {
  return axios.post(`${API_URL}/room`, {
    room_id: roomId,
    action: "join",
  });
};

// =========================================================
// GET MESSAGE HISTORY
// =========================================================
export const getRoomHistoryApi = async (roomId, sessionToken) => {
  return axios.get(
    `${API_URL}/history/${encodeURIComponent(roomId)}`,
    {
      params: { session_token: sessionToken },
    }
  );
};

// =========================================================
// DELETE MESSAGE
// Correct argument order: messageId, sessionToken
// =========================================================
export const deleteMessageApi = async (messageId, sessionToken) => {
  return axios.delete(
    `${API_URL}/message/${encodeURIComponent(messageId)}`,
    {
      params: { session_token: sessionToken },
    }
  );
};

// =========================================================
// GET ACTIVE USERS
// =========================================================
export const getActiveUsersApi = async (sessionToken) => {
  return axios.get(`${API_URL}/room/active-users`, {
    params: { session_token: sessionToken },
  });

};

// =========================================================
// FILE TO BASE64
// =========================================================
const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      try {
        const result = reader.result;

        if (typeof result !== "string") {
          throw new Error("Invalid file data");
        }

        const base64 = result.split(",")[1];

        if (!base64) {
          throw new Error("Could not convert file to Base64");
        }

        resolve(base64);
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = () => {
      reject(new Error("Could not read file"));
    };

    reader.readAsDataURL(file);
  });
};

// =========================================================
// UPLOAD FILE
// =========================================================
export const uploadFileApi = async (roomId, sessionToken, file) => {
  const base64Data = await fileToBase64(file);
  const formData = new URLSearchParams();

  formData.append("room_id", roomId);
  formData.append("session_token", sessionToken);
  formData.append("filename", file.name);
  formData.append(
    "content_type",
    file.type || "application/octet-stream"
  );
  formData.append("file_data", base64Data);

  return axios.post(`${API_URL}/upload`, formData, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
  });
};

// =========================================================
// DOWNLOAD FILE
// =========================================================
export const downloadFileApi = async (fileId, sessionToken) => {
  return axios.get(
    `${API_URL}/download/${encodeURIComponent(fileId)}`,
    {
      params: { session_token: sessionToken },
      responseType: "blob",
    }
  );
};

// =========================================================
// GET ROOM USERS
// This route must exist in your backend.
// =========================================================
export const getRoomUsersApi = async (roomId, sessionToken) => {
  return axios.get(`${API_URL}/room/users`, {
    params: {
      room_id: roomId,
      session_token: sessionToken,
    },
  });
};

// =========================================================
// TRANSFER ADMIN
// Sends the selected username, not another user's token.
// =========================================================

export const transferAdminApi = async (
  roomId,
  sessionToken,
  userName
) => {
  return axios.post(`${API_URL}/room/transfer-admin`, {
    room_id: roomId,
    session_token: sessionToken,
    user_name: userName,
  });
};


// =========================================================
// LEAVE ROOM
// =========================================================
export const leaveRoomApi = async (roomId, sessionToken) => {
  return axios.post(`${API_URL}/room/out`, null, {
    params: {
      room_id: roomId,
      session_token: sessionToken,
    },
  });
};
// =========================================================
// END ROOM

// =========================================================
export const endRoomApi = async (roomId, sessionToken) => {
  return axios.delete(`${API_URL}/room/delete`, {
    data: {
      room_id: roomId,
      session_token: sessionToken,
    },
  });
};


// =========================================================
// REMOVE / KICK USER (ADMIN ONLY)
// =========================================================
export const removeUserApi = async (
  roomId,
  sessionToken,
  userName
) => {
  return axios.delete(`${API_URL}/room/remove-user`, {
    data: {
      room_id: roomId,
      session_token: sessionToken,
      user_name: userName,
    },
  });
};

export const getMyDetailsApi = async (roomId, sessionToken) => {
  const response = await axios.get(
    `${API_URL}/room/get_my_details`,
    {
      params: {
        room_id: roomId,
        session_token: sessionToken,
      },
    }
  );

  return response.data;
};


export const changeRoomTypeApi = async (
  roomId,
  sessionToken,
  newType
) => {
  try {
    const response = await axios.patch(
      `${API_URL}/room/new-type`,
      {
        room_id: roomId,
        session_token: sessionToken,
        new_type: newType,
      }
    );

    return response.data;
  } catch (error) {
    console.error("Change Room Type API Error:", error);
    throw error;
  }
};



export const changeChatTypeApi = async (
  roomId,
  sessionToken,
  chatType
) => {
  const response = await axios.patch(
    `${API_URL}/room/chat-type`,
    {
      room_id: roomId,
      session_token: sessionToken,
      chat_type: chatType,
    }
  );

  return response.data;
};
