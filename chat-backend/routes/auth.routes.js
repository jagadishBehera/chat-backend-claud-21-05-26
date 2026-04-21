const express = require("express");
const router = express.Router();
const { register, login, getMe, logout } = require("../controllers/auth.controller");
const { protect } = require("../middleware/authMiddleware");
const { registerValidator, loginValidator } = require("../middleware/validationMiddleware");

// Public
router.post("/register", registerValidator, register);
router.post("/login", loginValidator, login);

// Protected
router.get("/me", protect, getMe);
router.post("/logout", protect, logout);

module.exports = router;