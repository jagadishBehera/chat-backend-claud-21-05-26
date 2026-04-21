const { Server } = require("socket.io");
const { verifyToken } = require("../utils/jwt.utils");
const User = require("../models/user.model");
const Message = require("../models/message.model");
const { handleMessageEvents } = require("./messageSocket");
const { handleTypingEvents } = require("./typingSocket");

// ─── In-memory map: userId → socketId ─────────────────────────────────────────
// For production with multiple server instances, replace with Redis
const onlineUsers = new Map(); // userId → socketId
const socketToUser = new Map(); // socketId → userId

let io;

const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_ORIGIN || "*",
      methods: ["GET", "POST"],
      credentials: true,
    },
    pingTimeout: 60000,    // Close connection if no pong in 60s
    pingInterval: 25000,   // Send ping every 25s
    transports: ["websocket", "polling"], // Prefer WS, fall back to polling
  });

  // ─── Auth Middleware (runs before any socket event) ──────────────────────────
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(" ")[1];

      if (!token) {
        return next(new Error("Authentication token missing"));
      }

      const decoded = verifyToken(token);
      const user = await User.findById(decoded.id).select("-password");

      if (!user) {
        return next(new Error("User not found"));
      }

      socket.user = user; // Attach user to socket for later use
      next();
    } catch (err) {
      next(new Error("Invalid or expired token"));
    }
  });

  // ─── Connection Handler ───────────────────────────────────────────────────────
  io.on("connection", async (socket) => {
    const userId = socket.user._id.toString();
    console.log(`🟢 Socket connected: ${socket.user.username} [${socket.id}]`);

    // Register in maps
    onlineUsers.set(userId, socket.id);
    socketToUser.set(socket.id, userId);

    // Make the socket join a personal room (userId as room name)
    // This allows targeting a user even if they reconnect with a new socketId
    socket.join(userId);

    // Mark user online in DB
    await User.findByIdAndUpdate(userId, {
      isOnline: true,
      socketId: socket.id,
      lastSeen: new Date(),
    });

    // Broadcast online status to everyone
    socket.broadcast.emit("userOnline", {
      userId,
      username: socket.user.username,
    });

    // Send current online users list to the newly connected user
    socket.emit("onlineUsers", Array.from(onlineUsers.keys()));

    // ─── Register Event Handlers ──────────────────────────────────────────────
    handleMessageEvents(io, socket, onlineUsers);
    handleTypingEvents(io, socket);

    // ─── Disconnect Handler ───────────────────────────────────────────────────
    socket.on("disconnect", async (reason) => {
      console.log(`🔴 Socket disconnected: ${socket.user.username} — ${reason}`);

      onlineUsers.delete(userId);
      socketToUser.delete(socket.id);

      await User.findByIdAndUpdate(userId, {
        isOnline: false,
        socketId: null,
        lastSeen: new Date(),
      });

      // Broadcast offline status with last seen time
      io.emit("userOffline", {
        userId,
        username: socket.user.username,
        lastSeen: new Date(),
      });
    });

    // ─── Error Handler ────────────────────────────────────────────────────────
    socket.on("error", (err) => {
      console.error(`Socket error for ${socket.user.username}:`, err.message);
    });
  });

  // Attach io to be accessible in controllers via req.app.get("io")
  // (set in app.js after initSocket is called — we export io for that)

  console.log("📡 Socket.io initialized");
  return io;
};

// ─── Helpers (used by controllers) ────────────────────────────────────────────
const getReceiverSocketId = (receiverId) => onlineUsers.get(receiverId.toString());
const getIO = () => io;
const isUserOnline = (userId) => onlineUsers.has(userId.toString());
const getOnlineUsers = () => Array.from(onlineUsers.keys());

module.exports = {
  initSocket,
  getIO,
  getReceiverSocketId,
  isUserOnline,
  getOnlineUsers,
};