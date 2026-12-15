
// import React, { useEffect, useState } from "react";
// import { useNavigate, useParams } from "react-router-dom";
// import { getRoomHistoryApi } from "../api/roomApi";

// function History() {
//   const { roomId } = useParams();
//   const navigate = useNavigate();

//   const sessionToken = sessionStorage.getItem("session_token");

//   const [messages, setMessages] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState("");

//   useEffect(() => {
//     let cancelled = false;

//     const loadHistory = async () => {
//       try {
//         setLoading(true);
//         setError("");

//         if (!sessionToken) {
//           throw new Error("Session token is missing. Please join the room again.");
//         }

//         const response = await getRoomHistoryApi(
//           roomId,
//           sessionToken
//         );

//         const data = response.data;

//         const history =
//           data?.messages ??
//           data?.data?.messages ??
//           data?.data ??
//           [];

//         if (!cancelled) {
//           setMessages(Array.isArray(history) ? history : []);
//         }
//       } catch (err) {
//         if (!cancelled) {
//           setError(
//             err.response?.data?.detail ||
//             err.message ||
//             "Unable to load message history."
//           );
//         }
//       } finally {
//         if (!cancelled) {
//           setLoading(false);
//         }
//       }
//     };

//     loadHistory();

//     return () => {
//       cancelled = true;
//     };
//   }, [roomId, sessionToken]);

//   const formatTime = (value) => {
//     if (!value) return "";

//     const date = new Date(value);

//     if (Number.isNaN(date.getTime())) return "";

//     return date.toLocaleString();
//   };

//   return (
//     <div className="history-page">
//       <header className="history-header">
//         <div>
//           <h1>Message History</h1>
//           <p>Room · {roomId}</p>
//         </div>

        
//       </header>

//       <main className="history-messages">
//         {loading ? (
//           <p>Loading messages...</p>
//         ) : error ? (
//           <p className="history-error">{error}</p>
//         ) : messages.length === 0 ? (
//           <p>No previous messages found.</p>
//         ) : (
//           messages.map((item, index) => (
//             <div
//               className="history-message"
//               key={
//                 item._id ||
//                 item.message_id ||
//                 index
//               }
//             >
//               <div className="history-message-info">
//                 <strong>
//                   {item.user_name || item.username || "User"}
//                 </strong>

//                 <span>
//                   {formatTime(item.sent_at || item.created_at)}
//                 </span>
//               </div>

//               {item.message && (
//                 <p>{item.message}</p>
//               )}

//               {item.file_id && (
//                 <p>
//                   Shared file: {item.filename || "Attachment"}
//                 </p>
//               )}
//             </div>
//           ))
//         )}
//       </main>
//     </div>
//   );
// }

// export default History;
