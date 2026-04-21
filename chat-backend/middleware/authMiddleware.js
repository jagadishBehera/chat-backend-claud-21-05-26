const { verifyToken } = require("../utils/jwt.utils");
const User = require("../models/user.model");
const { sendError } = require("../utils/response.utils");

/**
 * Protect routes — verifies JWT and attaches req.user
 */
const protect = async (req, res, next) => {
  try {
    let token;

    // Accept token from Authorization header or cookie
    if (req.headers.authorization?.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return sendError(res, { message: "Not authorized. No token provided.", statusCode: 401 });
    }

    // Decode
    const decoded = verifyToken(token);

    // Fetch user (exclude password)
    const user = await User.findById(decoded.id).select("-password -socketId");
    if (!user) {
      return sendError(res, { message: "User no longer exists.", statusCode: 401 });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError") {
      return sendError(res, { message: "Invalid token.", statusCode: 401 });
    }
    if (error.name === "TokenExpiredError") {
      return sendError(res, { message: "Token has expired. Please log in again.", statusCode: 401 });
    }
    next(error);
  }
};

module.exports = { protect };