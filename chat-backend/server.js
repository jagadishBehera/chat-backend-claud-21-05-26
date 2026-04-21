const http = require("http");
const app = require("./app");
const { connectDB } = require("./config/db");
const { initSocket, getIO } = require("./socket/socketManager");
require("dotenv").config();

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

// Initialize Socket.io
initSocket(server);

// Connect DB then start listening
connectDB().then(() => {
  // Attach io so controllers can emit via req.app.get("io")
  app.set("io", getIO());

  server.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT} [${process.env.NODE_ENV}]`);
    console.log(`📡 WebSocket ready`);
  });
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("SIGTERM received. Shutting down gracefully...");
  server.close(() => {
    console.log("Server closed.");
    process.exit(0);
  });
});