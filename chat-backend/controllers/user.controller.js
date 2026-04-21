const User = require("../models/user.model");
const { sendSuccess, sendError } = require("../utils/response.utils");

// ─── GET /api/users ────────────────────────────────────────────────────────────
// Search / list users (for starting new chats)
const getUsers = async (req, res, next) => {
  try {
    const { search = "", page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const query = {
      _id: { $ne: req.user._id }, // Exclude self
    };

    if (search.trim()) {
      query.$or = [
        { username: { $regex: search.trim(), $options: "i" } },
        { email: { $regex: search.trim(), $options: "i" } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .select("username email avatar bio isOnline lastSeen")
        .skip(skip)
        .limit(Number(limit))
        .sort({ isOnline: -1, username: 1 }),
      User.countDocuments(query),
    ]);

    return sendSuccess(res, {
      data: { users },
      meta: {
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/users/:userId ────────────────────────────────────────────────────
const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.userId).select(
      "username email avatar bio isOnline lastSeen createdAt"
    );

    if (!user) {
      return sendError(res, { message: "User not found.", statusCode: 404 });
    }

    return sendSuccess(res, { data: { user } });
  } catch (err) {
    next(err);
  }
};

// ─── PATCH /api/users/profile ──────────────────────────────────────────────────
const updateProfile = async (req, res, next) => {
  try {
    const { username, bio, avatar } = req.body;

    // Check username uniqueness if changing
    if (username && username !== req.user.username) {
      const taken = await User.findOne({ username });
      if (taken) {
        return sendError(res, { message: "Username already taken.", statusCode: 409 });
      }
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { ...(username && { username }), ...(bio !== undefined && { bio }), ...(avatar && { avatar }) },
      { new: true, runValidators: true }
    ).select("username email avatar bio isOnline lastSeen");

    return sendSuccess(res, {
      message: "Profile updated.",
      data: { user: updated },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { getUsers, getUserById, updateProfile };