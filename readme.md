# 💬 Chat Backend — MERN + Socket.io

Production-ready real-time one-to-one chat backend with JWT auth, MongoDB, and Socket.io.

---

## 📁 Folder Structure

```
chat-backend/
├── server.js                   # Entry point — HTTP + Socket.io bootstrap
├── app.js                      # Express app, middleware, routes
├── .env.example                # Environment variables template
├── package.json
│
├── config/
│   └── db.js                   # MongoDB connection with reconnect logic
│
├── models/
│   ├── user.model.js           # User schema (auth, online status, avatar)
│   └── message.model.js        # Message schema (status, conversationId, soft-delete)
│
├── controllers/
│   ├── auth.controller.js      # register, login, getMe, logout
│   ├── user.controller.js      # getUsers, getUserById, updateProfile
│   └── message.controller.js  # sendMessage, getMessages, getConversations, deleteMessage
│
├── routes/
│   ├── auth.routes.js
│   ├── user.routes.js
│   └── message.routes.js
│
├── middleware/
│   ├── authMiddleware.js       # JWT verification → req.user
│   ├── errorMiddleware.js      # Global error + 404 handler
│   └── validationMiddleware.js # express-validator rules
│
├── socket/
│   ├── socketManager.js        # Socket.io init, auth, online tracking
│   ├── messageSocket.js        # sendMessage, markDelivered, markSeen, deleteMessage
│   └── typingSocket.js         # typing, stopTyping with auto-debounce
│
└── utils/
    ├── jwt.utils.js            # generateToken, verifyToken
    └── response.utils.js       # sendSuccess, sendError helpers
```

---

## 🚀 Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit MONGO_URI, JWT_SECRET, CLIENT_ORIGIN

# 3. Run in development
npm run dev

# 4. Run in production
npm start
```

---

## 🔌 API Endpoints

### Auth
| Method | Endpoint            | Auth | Description          |
|--------|---------------------|------|----------------------|
| POST   | /api/auth/register  | ✗    | Create account       |
| POST   | /api/auth/login     | ✗    | Login, get JWT       |
| GET    | /api/auth/me        | ✓    | Get current user     |
| POST   | /api/auth/logout    | ✓    | Mark offline, clear  |

### Users
| Method | Endpoint              | Auth | Description              |
|--------|-----------------------|------|--------------------------|
| GET    | /api/users            | ✓    | Search users (inbox UI)  |
| GET    | /api/users/:userId    | ✓    | Get user profile         |
| PATCH  | /api/users/profile    | ✓    | Update bio/avatar        |

### Messages
| Method | Endpoint                       | Auth | Description              |
|--------|--------------------------------|------|--------------------------|
| GET    | /api/messages/conversations    | ✓    | Get inbox list           |
| GET    | /api/messages/:otherUserId     | ✓    | Get chat history         |
| POST   | /api/messages/:receiverId      | ✓    | Send message (REST)      |
| DELETE | /api/messages/:messageId       | ✓    | Soft-delete message      |

---

## 📡 Socket.io Event Flow

### Client → Server
```
connect          { auth: { token } }          — Initial handshake
sendMessage      { receiverId, message, messageType, tempId }
markDelivered    { messageIds: [] }
markSeen         { conversationId, otherUserId }
deleteMessage    { messageId, conversationId, receiverId }
typing           { receiverId, conversationId }
stopTyping       { receiverId, conversationId }
disconnect       —
```

### Server → Client
```
onlineUsers      userId[]                     — On connect: current online users
newMessage       { message }                  — Incoming message
messageSent      { message, tempId }          — Your message confirmed/stored
messagesSeen     { conversationId, seenBy, seenAt }
messagesDelivered { messageIds, deliveredTo }
messageDeleted   { messageId, conversationId }
userOnline       { userId, username }
userOffline      { userId, username, lastSeen }
userTyping       { senderId, senderUsername, conversationId }
userStoppedTyping { senderId, conversationId }
```

---

## 🔐 Message Status Flow

```
[SENT] → receiver offline, stored in DB
  ↓
[DELIVERED] → receiver comes online / opens app, emits markDelivered
  ↓
[SEEN] → receiver opens conversation, emits markSeen
```

---

## 💾 conversationId Design

Messages between two users share a deterministic `conversationId`:

```js
// Always sort IDs so A→B and B→A produce the same key
const ids = [userId1, userId2].sort();
conversationId = `${ids[0]}_${ids[1]}`;
```

This avoids needing a separate Conversation collection and makes queries fast with a compound index on `{ conversationId, createdAt }`.

---

## 🔮 Production Checklist

- [ ] Replace in-memory `onlineUsers` Map with **Redis** (for multi-instance scaling)
- [ ] Add **refresh token** rotation (currently single JWT)
- [ ] Add **media upload** support (S3/Cloudflare R2 for images)
- [ ] Enable **MongoDB Atlas** with connection string in MONGO_URI
- [ ] Set up **PM2** or Docker for process management
- [ ] Add **push notifications** (Expo Push / FCM) for background messages
- [ ] Implement **message pagination** with infinite scroll (cursor-based `before` param)
- [ ] Add **end-to-end encryption** if required (Signal Protocol)