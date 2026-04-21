const express = require("express");
const router = express.Router();
const { getUsers, getUserById, updateProfile } = require("../controllers/user.controller");
const { protect } = require("../middleware/authMiddleware");

// All user routes require authentication
router.use(protect);

router.get("/", getUsers);              // GET /api/users?search=john&page=1&limit=20
router.get("/:userId", getUserById);   // GET /api/users/:userId
router.patch("/profile", updateProfile); // PATCH /api/users/profile

module.exports = router;