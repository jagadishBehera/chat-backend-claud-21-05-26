const User = require("../models/user.model");
const { generateToken } = require("../utils/jwt.utils");
const { sendSuccess, sendError } = require("../utils/response.utils");

// ─── POST /api/auth/register ───────────────────────────────────────────────────
const register = async (req, res, next) => {
  try {
    const { username, email, password, avatar, bio } = req.body;

    // Check for existing user
    const existing = await User.findOne({ $or: [{ email }, { username }] });
    if (existing) {
      const field = existing.email === email ? "Email" : "Username";
      return sendError(res, { message: `${field} is already taken.`, statusCode: 409 });
    }

    const user = await User.create({ username, email, password, avatar, bio });
    const token = generateToken(user._id);

    return sendSuccess(res, {
      message: "Account created successfully.",
      statusCode: 201,
      data: {
        user: user.toPublicJSON(),
        token,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/auth/login ──────────────────────────────────────────────────────
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Explicitly select password since it's hidden by default
    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return sendError(res, { message: "Invalid credentials.", statusCode: 401 });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return sendError(res, { message: "Invalid credentials.", statusCode: 401 });
    }

    const token = generateToken(user._id);

    return sendSuccess(res, {
      message: "Login successful.",
      data: {
        user: user.toPublicJSON(),
        token,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/auth/me ──────────────────────────────────────────────────────────
const getMe = async (req, res, next) => {
  try {
    return sendSuccess(res, {
      data: { user: req.user.toPublicJSON() },
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/auth/logout ─────────────────────────────────────────────────────
// JWT is stateless; client deletes token. Server marks user offline.
const logout = async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      isOnline: false,
      lastSeen: new Date(),
      socketId: null,
    });

    return sendSuccess(res, { message: "Logged out successfully." });
  } catch (err) {
    next(err);
  }
};

module.exports = { register, login, getMe, logout };