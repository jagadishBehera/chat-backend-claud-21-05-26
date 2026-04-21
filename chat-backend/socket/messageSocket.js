const Message = require("../models/message.model");
const User = require("../models/user.model");

/**
 * Handle all message-related socket events
 * @param {Server} io - Socket.io server instance
 * @param {Socket} socket - Individual client socket
 * @param {Map} onlineUsers - userId → socketId map
 */
const handleMessageEvents = (io, socket, onlineUsers) => {
  const senderId = socket.user._id.toString();

  // ─── EVENT: sendMessage ──────────────────────────────────────────────────────
  /**
   * Client emits:
   * {
   *   receiverId: "mongoObjectId",
   *   message: "Hello!",
   *   messageType: "text",       // optional, default: "text"
   *   tempId: "uuid-on-client"   // optional: client-side temp ID for optimistic UI
   * }
   *
   * Server emits back:
   *   to sender  → "messageSent"  { message, tempId }
   *   to receiver → "newMessage"  { message }
   */
  socket.on("sendMessage", async (data, callback) => {
    try {
      const { receiverId, message, messageType = "text", tempId } = data;

      // Basic validation
      if (!receiverId || !message?.trim()) {
        return callback?.({ error: "receiverId and message are required" });
      }

      if (senderId === receiverId) {
        return callback?.({ error: "Cannot send message to yourself" });
      }

      // Verify receiver exists
      const receiver = await User.findById(receiverId).select("_id isOnline");
      if (!receiver) {
        return callback?.({ error: "Receiver not found" });
      }

      const conversationId = Message.buildConversationId(senderId, receiverId);
      const isReceiverOnline = onlineUsers.has(receiverId);

      // Save message to DB
      const newMessage = await Message.create({
        senderId,
        receiverId,
        conversationId,
        message: message.trim(),
        messageType,
        status: isReceiverOnline ? "delivered" : "sent",
        ...(isReceiverOnline && { deliveredAt: new Date() }),
      });

      const populatedMessage = await Message.findById(newMessage._id)
        .populate("senderId", "username avatar")
        .populate("receiverId", "username avatar")
        .lean();

      // Acknowledge to sender
      socket.emit("messageSent", {
        message: populatedMessage,
        tempId, // Client matches this to replace optimistic message
      });

      // Deliver to receiver's personal room (handles multiple tabs / reconnects)
      io.to(receiverId).emit("newMessage", { message: populatedMessage });

    } catch (err) {
      console.error("sendMessage error:", err.message);
      callback?.({ error: "Failed to send message. Please try again." });
    }
  });

  // ─── EVENT: markDelivered ────────────────────────────────────────────────────
  /**
   * Emitted when client receives messages (background delivery confirmation)
   * Client emits: { messageIds: ["id1", "id2"] }
   */
  socket.on("markDelivered", async ({ messageIds }) => {
    try {
      if (!Array.isArray(messageIds) || messageIds.length === 0) return;

      await Message.updateMany(
        {
          _id: { $in: messageIds },
          receiverId: senderId,
          status: "sent",
        },
        { status: "delivered", deliveredAt: new Date() }
      );

      // Notify original senders
      const messages = await Message.find({ _id: { $in: messageIds } })
        .select("senderId conversationId")
        .lean();

      const senderIds = [...new Set(messages.map((m) => m.senderId.toString()))];
      senderIds.forEach((sid) => {
        io.to(sid).emit("messagesDelivered", {
          messageIds,
          deliveredTo: senderId,
          deliveredAt: new Date(),
        });
      });
    } catch (err) {
      console.error("markDelivered error:", err.message);
    }
  });

  // ─── EVENT: markSeen ─────────────────────────────────────────────────────────
  /**
   * Emitted when user opens a conversation and reads messages
   * Client emits: { conversationId: "...", otherUserId: "..." }
   *
   * Server emits to sender: "messagesSeen" { conversationId, seenBy, seenAt }
   */
  socket.on("markSeen", async ({ conversationId, otherUserId }) => {
    try {
      if (!conversationId || !otherUserId) return;

      const result = await Message.updateMany(
        {
          conversationId,
          receiverId: senderId,
          status: { $ne: "seen" },
        },
        { status: "seen", seenAt: new Date() }
      );

      if (result.modifiedCount > 0) {
        // Tell the other user their messages were seen
        io.to(otherUserId).emit("messagesSeen", {
          conversationId,
          seenBy: senderId,
          seenAt: new Date(),
        });
      }
    } catch (err) {
      console.error("markSeen error:", err.message);
    }
  });

  // ─── EVENT: deleteMessage ────────────────────────────────────────────────────
  /**
   * Client emits: { messageId: "...", conversationId: "...", receiverId: "..." }
   */
  socket.on("deleteMessage", async ({ messageId, conversationId, receiverId }) => {
    try {
      const message = await Message.findOne({
        _id: messageId,
        senderId,
      });

      if (!message) return;

      await Message.findByIdAndUpdate(messageId, {
        isDeleted: true,
        deletedAt: new Date(),
        message: "This message was deleted.",
      });

      // Notify both parties
      socket.emit("messageDeleted", { messageId, conversationId });
      io.to(receiverId).emit("messageDeleted", { messageId, conversationId });
    } catch (err) {
      console.error("deleteMessage error:", err.message);
    }
  });
};

module.exports = { handleMessageEvents };