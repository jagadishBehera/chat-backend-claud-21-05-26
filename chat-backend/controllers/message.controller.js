const Message = require("../models/message.model");
const User = require("../models/user.model");
const { sendSuccess, sendError } = require("../utils/response.utils");
const { getReceiverSocketId } = require("../socket/socketManager");

// ─── POST /api/messages/:receiverId ───────────────────────────────────────────
// Send a message via REST (Socket.io is preferred for real-time; this is a fallback)
const sendMessage = async (req, res, next) => {
  try {
    const { receiverId } = req.params;
    const { message, messageType = "text" } = req.body;
    const senderId = req.user._id;

    if (senderId.toString() === receiverId) {
      return sendError(res, { message: "Cannot send message to yourself.", statusCode: 400 });
    }

    const receiver = await User.findById(receiverId);
    if (!receiver) {
      return sendError(res, { message: "Receiver not found.", statusCode: 404 });
    }

    const conversationId = Message.buildConversationId(senderId, receiverId);

    const newMessage = await Message.create({
      senderId,
      receiverId,
      conversationId,
      message,
      messageType,
    });

    // Emit via socket if receiver is online (handled by socket layer in real usage)
    const io = req.app.get("io");
    const receiverSocketId = getReceiverSocketId(receiverId.toString());
    if (io && receiverSocketId) {
      io.to(receiverSocketId).emit("newMessage", newMessage);
      // Mark as delivered immediately since receiver is online
      await Message.findByIdAndUpdate(newMessage._id, {
        status: "delivered",
        deliveredAt: new Date(),
      });
    }

    return sendSuccess(res, {
      message: "Message sent.",
      statusCode: 201,
      data: { message: newMessage },
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/messages/:otherUserId ───────────────────────────────────────────
// Fetch paginated chat history between two users
const getMessages = async (req, res, next) => {
  try {
    const { otherUserId } = req.params;
    const myId = req.user._id;
    const { page = 1, limit = 50, before } = req.query;

    const conversationId = Message.buildConversationId(myId, otherUserId);

    const query = { conversationId, isDeleted: false };
    // Cursor-based pagination: messages before a given timestamp (for "load more")
    if (before) {
      query.createdAt = { $lt: new Date(before) };
    }

    const messages = await Message.find(query)
      .sort({ createdAt: -1 }) // Newest first, client reverses for display
      .limit(Number(limit))
      .populate("senderId", "username avatar")
      .populate("receiverId", "username avatar")
      .lean();

    // Mark unread messages as seen
    const unseenIds = messages
      .filter((m) => m.receiverId._id.toString() === myId.toString() && m.status !== "seen")
      .map((m) => m._id);

    if (unseenIds.length > 0) {
      await Message.updateMany(
        { _id: { $in: unseenIds } },
        { status: "seen", seenAt: new Date() }
      );

      // Notify sender(s) via socket
      const io = req.app.get("io");
      if (io) {
        const senderSocketId = getReceiverSocketId(otherUserId);
        if (senderSocketId) {
          io.to(senderSocketId).emit("messagesSeen", {
            conversationId,
            seenBy: myId,
            seenAt: new Date(),
          });
        }
      }
    }

    const total = await Message.countDocuments({ conversationId, isDeleted: false });

    return sendSuccess(res, {
      data: { messages: messages.reverse() }, // Return chronological order
      meta: { total, page: Number(page), limit: Number(limit) },
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/messages/conversations ─────────────────────────────────────────
// Get inbox: list of conversations with last message
const getConversations = async (req, res, next) => {
  try {
    const conversations = await Message.getConversations(req.user._id);
    return sendSuccess(res, { data: { conversations } });
  } catch (err) {
    next(err);
  }
};

// ─── DELETE /api/messages/:messageId ─────────────────────────────────────────
const deleteMessage = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.messageId);

    if (!message) {
      return sendError(res, { message: "Message not found.", statusCode: 404 });
    }

    if (message.senderId.toString() !== req.user._id.toString()) {
      return sendError(res, { message: "Not authorized to delete this message.", statusCode: 403 });
    }

    // Soft delete
    await Message.findByIdAndUpdate(req.params.messageId, {
      isDeleted: true,
      deletedAt: new Date(),
      message: "This message was deleted.",
    });

    return sendSuccess(res, { message: "Message deleted." });
  } catch (err) {
    next(err);
  }
};

module.exports = { sendMessage, getMessages, getConversations, deleteMessage };