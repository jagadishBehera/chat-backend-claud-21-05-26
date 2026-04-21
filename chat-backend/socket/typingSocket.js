/**
 * Handle typing indicator events.
 * We use in-memory debounce tracking to avoid DB writes for typing state.
 *
 * @param {Server} io
 * @param {Socket} socket
 */

const typingTimers = new Map(); // `${senderId}:${receiverId}` → timer

const handleTypingEvents = (io, socket) => {
  const senderId = socket.user._id.toString();

  // ─── EVENT: typing ────────────────────────────────────────────────────────────
  /**
   * Client emits: { receiverId: "...", conversationId: "..." }
   * Server emits to receiver: "userTyping" { senderId, conversationId }
   *
   * Auto-stops after 3s of no activity (handles crash/tab close gracefully)
   */
  socket.on("typing", ({ receiverId, conversationId }) => {
    if (!receiverId) return;

    const timerKey = `${senderId}:${receiverId}`;

    // Emit typing indicator to receiver's personal room
    io.to(receiverId).emit("userTyping", {
      senderId,
      senderUsername: socket.user.username,
      conversationId,
    });

    // Clear previous auto-stop timer
    if (typingTimers.has(timerKey)) {
      clearTimeout(typingTimers.get(timerKey));
    }

    // Auto-stop typing indicator after 3 seconds of inactivity
    const timer = setTimeout(() => {
      io.to(receiverId).emit("userStoppedTyping", {
        senderId,
        conversationId,
      });
      typingTimers.delete(timerKey);
    }, 3000);

    typingTimers.set(timerKey, timer);
  });

  // ─── EVENT: stopTyping ────────────────────────────────────────────────────────
  /**
   * Explicitly called when user sends message or clears input
   * Client emits: { receiverId: "...", conversationId: "..." }
   */
  socket.on("stopTyping", ({ receiverId, conversationId }) => {
    if (!receiverId) return;

    const timerKey = `${senderId}:${receiverId}`;

    // Cancel the auto-stop timer
    if (typingTimers.has(timerKey)) {
      clearTimeout(typingTimers.get(timerKey));
      typingTimers.delete(timerKey);
    }

    io.to(receiverId).emit("userStoppedTyping", {
      senderId,
      conversationId,
    });
  });

  // ─── Cleanup on Disconnect ────────────────────────────────────────────────────
  socket.on("disconnect", () => {
    // Clear all timers where this user is the sender
    for (const [key, timer] of typingTimers.entries()) {
      if (key.startsWith(`${senderId}:`)) {
        clearTimeout(timer);
        typingTimers.delete(key);
      }
    }
  });
};

module.exports = { handleTypingEvents };