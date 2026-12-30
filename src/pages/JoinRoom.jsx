import {
  useState
} from "react";

import {
  useNavigate
} from "react-router-dom";

import { getRoomHistoryApi } from "../api/roomApi";

function JoinRoom() {

  const navigate = useNavigate();

  const [roomId, setRoomId] =
    useState("");

  const [error, setError] =
    useState("");

  const [loading, setLoading] =
    useState(false);


  const handleJoinRoom = async () => {

    setError("");

    const trimmedRoomId = roomId.trim();
    if (
      trimmedRoomId.length < 2 ||
      trimmedRoomId.length > 16 ||
      /[\u0000-\u001F\u007F]/.test(trimmedRoomId)
    ) {
      setError("Room ID must contain 2 to 16 characters.");

      return;
    }

    try {

      setLoading(true);

      const response =
      await getRoomHistoryApi(trimmedRoomId);

      navigate(
        `/room/${encodeURIComponent(response.room_id)}`
      );

    } catch (error) {

      setError(
        error.response?.data?.detail ||
        "Room not found"
      );

    } finally {

      setLoading(false);

    }
  };


  return (

    <div className="home-page">

      <div className="home-container">

        <img
          src="/quick-share-logo.png"
          alt="Quick Share"
          className="home-logo"
        />


        <h1>
          Join Room
        </h1>


        <div className="room-form">

          <label>
            Room ID
          </label>


          <input
            type="text"
            minLength={2}
            maxLength={16}
            title="Use 2 to 16 characters"
            placeholder="Enter Room ID (2-16 characters)"
            value={roomId}
            onChange={(event) =>
              setRoomId(event.target.value.slice(0, 16))
            }
          />


          {error && (
            <p className="error-message">
              {error}
            </p>
          )}


          <button
            className="create-button"
            onClick={handleJoinRoom}
            disabled={loading}
          >
            {loading
              ? "Joining..."
              : "Join Room"
            }
          </button>

        </div>

      </div>

    </div>
  );
}


export default JoinRoom;