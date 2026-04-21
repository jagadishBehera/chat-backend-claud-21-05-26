const mongoose = require("mongoose");

// ─── Message Status Enum ───────────────────────────────────────────────────────
const MESSAGE_STATUS = {
  SENT: "sent",         // Stored in DB, not yet delivered
  DELIVERED: "delivered", // Delivered to recipient's device
  SEEN: "seen",         // Recipient has read the message
};

const messageSchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // Denormalized conversation key: sorted pair of user IDs
    // Format: "smallerId_largerId" — deterministic regardless of who queries
    conversationId: {
      type: String,
      required: true,
      index: true,
    },
    message: {
      type: String,
      required: [true, "Message content is required"],
      trim: true,
      maxlength: [4000, "Message cannot exceed 4000 characters"],
    },
    messageType: {
      type: String,
      enum: ["text", "image", "file"],
      default: "text",
    },
    status: {
      type: String,
      enum: Object.values(MESSAGE_STATUS),
      default: MESSAGE_STATUS.SENT,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    seenAt: {
      type: Date,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt = message send time
  }
);

// ─── Compound Indexes for Efficient Queries ────────────────────────────────────
// Primary query: fetch messages in a conversation, sorted by time
messageSchema.index({ conversationId: 1, createdAt: -1 });

// For marking messages as seen: find unseen messages between two users
messageSchema.index({ receiverId: 1, senderId: 1, status: 1 });

// ─── Static: Build Conversation ID ────────────────────────────────────────────
messageSchema.statics.buildConversationId = function (userId1, userId2) {
  const ids = [userId1.toString(), userId2.toString()].sort();
  return `${ids[0]}_${ids[1]}`;
};

// ─── Static: Get Conversations List (Inbox) ────────────────────────────────────
messageSchema.statics.getConversations = async function (userId) {
  // Get the latest message from each unique conversation involving the user
  return this.aggregate([
    {
      $match: {
        $or: [
          { senderId: new mongoose.Types.ObjectId(userId) },
          { receiverId: new mongoose.Types.ObjectId(userId) },
        ],
        isDeleted: false,
      },
    },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: "$conversationId",
        lastMessage: { $first: "$$ROOT" },
        unreadCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$receiverId", new mongoose.Types.ObjectId(userId)] },
                  { $ne: ["$status", "seen"] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
    { $sort: { "lastMessage.createdAt": -1 } },
    {
      $lookup: {
        from: "users",
        localField: "lastMessage.senderId",
        foreignField: "_id",
        as: "sender",
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "lastMessage.receiverId",
        foreignField: "_id",
        as: "receiver",
      },
    },
    {
      $project: {
        conversationId: "$_id",
        lastMessage: 1,
        unreadCount: 1,
        "sender._id": 1,
        "sender.username": 1,
        "sender.avatar": 1,
        "sender.isOnline": 1,
        "receiver._id": 1,
        "receiver.username": 1,
        "receiver.avatar": 1,
        "receiver.isOnline": 1,
      },
    },
  ]);
};

module.exports = mongoose.model("Message", messageSchema);
module.exports.MESSAGE_STATUS = MESSAGE_STATUS;