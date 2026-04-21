const express = require("express");
const router = express.Router();
const {
  sendMessage,
  getMessages,
  getConversations,
  deleteMessage,
} = require("../controllers/message.controller");
const { protect } = require("../middleware/authMiddleware");
const { sendMessageValidator } = require("../middleware/validationMiddleware");

router.use(protect);

router.get("/conversations", getConversations); // GET /api/messages/conversations
router.get("/:otherUserId", getMessages);       // GET /api/messages/:otherUserId
router.post("/:receiverId", sendMessageValidator, sendMessage); // POST /api/messages/:receiverId
router.delete("/:messageId", deleteMessage);    // DELETE /api/messages/:messageId

module.exports = router;