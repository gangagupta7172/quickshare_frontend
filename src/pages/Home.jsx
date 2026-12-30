
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  createRoomApi,
  joinRoomApi,
} from "../api/roomApi";
import { ArrowRight, LogIn, Plus, Users } from "lucide-react";

function Home() {
  const navigate = useNavigate();

  const [roomId, setRoomId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const getApiErrorMessage = (err, fallback) => {
    const detail = err?.response?.data?.detail ?? err?.message;

    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }

    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => {
          if (typeof item === "string") return item;
          if (typeof item?.msg === "string") {
            const location = Array.isArray(item.loc)
              ? item.loc.join(".")
              : "";
            return location ? `${location}: ${item.msg}` : item.msg;
          }
          return "";
        })
        .filter(Boolean);

      if (messages.length) return messages.join("; ");
    }

    if (detail && typeof detail === "object" && typeof detail.msg === "string") {
      return detail.msg;
    }

    return fallback;
  };

  
  const validateRoomId = () => {
    const trimmedRoomId = roomId.trim();

    if (
      trimmedRoomId.length < 2 ||
      trimmedRoomId.length > 16 ||
      /[\u0000-\u001F\u007F]/.test(trimmedRoomId)
    ) {
      setError("Room ID must contain 2 to 16 characters.");
      return false;
    }

    setError("");
    return true;
  };

 
  const saveSessionAndNavigate = (data) => {
    if (!data.session_token || !data.room_id) {
      throw new Error(
        "Backend did not return a valid session or Room ID."
      );
    }

    sessionStorage.setItem("session_token", data.session_token);
    sessionStorage.setItem("user_name", data.user_name || "");
    sessionStorage.setItem("room_id", data.room_id);

    

    navigate(`/room/${encodeURIComponent(data.room_id)}`);
  };

  
  const handleCreateRoom = async () => {
    if (!validateRoomId()) return;

    try {
      setLoading(true);
      setError("");

      const finalRoomId = roomId.trim();

      const response = await createRoomApi(finalRoomId);
      const data = response.data;

      saveSessionAndNavigate(data);
    } catch (err) {
      console.error("Create Room API Error:", err);
      console.error("Backend response:", err.response?.data);

      const detail = err.response?.data?.detail;

      if (
        err.response?.status === 409 ||
        err.response?.status === 400 &&
          String(detail).toLowerCase().includes("already exists")
      ) {
        setError("Room already exists. Please join this room.");
      } else {
        setError(getApiErrorMessage(err, "Failed to create room."));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async () => {
    if (!validateRoomId()) return;

    try {
      setLoading(true);
      setError("");

      const finalRoomId = roomId.trim();

      const response = await joinRoomApi(finalRoomId);
      const data = response.data;

      saveSessionAndNavigate(data);
    } catch (err) {
      console.error("Join Room API Error:", err);
      console.error("Backend response:", err.response?.data);

      setError(
        err.response?.status === 404
          ? "Room not found. Please create the room first."
          : getApiErrorMessage(err, "Failed to join room.")
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="home-page quick-share-home-page">
      <main className="home-container">
        <a
          className="home-banner-link"
          href="https://mothermiracle.com/"
          aria-label="Visit Mother Miracle School website"
        >
          <img
            className="home-banner"
            src="/mother-miracle-school-banner.jpeg"
            alt="Mother Miracle School - Breaking the Cycle of Poverty through Education, Nutrition, and Healthcare."
          />
        </a>

        <section className="home-card" aria-label="Quick Share room access">
          <div className="main-logo" aria-hidden="true">
            <span className="logo-q">Q</span>
            <span className="logo-lightning">⚡</span>
            <span className="logo-s">S</span>
          </div>

          <h1 className="home-title">
            Quick <span>Share</span>
          </h1>

          <p className="home-tagline">
            Connect <span>•</span> Share <span>•</span> Collaborate
          </p>

          <div className="home-form">
            <label htmlFor="room-id">Enter Room ID</label>

            <div className="room-id-input-wrap">
              <Users className="room-id-icon" size={20} aria-hidden="true" />
              <input
                id="room-id"
                type="text"
                minLength={2}
                maxLength={16}
                title="Use 2 to 16 characters"
                placeholder="Enter Room ID (2-16 characters)"
                value={roomId}
                onChange={(event) => {
                  setRoomId(event.target.value.slice(0, 16));
                  setError("");
                }}
                disabled={loading}
              />
            </div>

            {error && (
              <p className="home-error" role="alert">
                {error}
              </p>
            )}

            <div className="home-buttons">
              <button
                type="button"
                className="join-room-button"
                onClick={handleJoinRoom}
                disabled={loading}
              >
                <LogIn size={20} aria-hidden="true" />
                <span>{loading ? "Please wait..." : "Join Room"}</span>
              </button>

              <button
                type="button"
                className="create-room-button"
                onClick={handleCreateRoom}
                disabled={loading}
              >
                <Plus size={23} strokeWidth={3} aria-hidden="true" />
                <span>{loading ? "Please wait..." : "Create Room"}</span>
                {!loading && <ArrowRight size={19} aria-hidden="true" />}
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Home;