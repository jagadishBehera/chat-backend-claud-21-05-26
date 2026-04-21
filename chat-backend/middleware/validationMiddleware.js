const { body, validationResult } = require("express-validator");
const { sendError } = require("../utils/response.utils");

// ─── Middleware: Run validations and return errors if any ─────────────────────
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, {
      message: "Validation failed",
      statusCode: 400,
      errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }
  next();
};

// ─── Auth Validators ───────────────────────────────────────────────────────────
const registerValidator = [
  body("username")
    .trim()
    .isLength({ min: 3, max: 30 }).withMessage("Username must be 3–30 characters")
    .matches(/^[a-zA-Z0-9_]+$/).withMessage("Username can only contain letters, numbers, underscores"),
  body("email").isEmail().normalizeEmail().withMessage("Valid email is required"),
  body("password")
    .isLength({ min: 8 }).withMessage("Password must be at least 8 characters")
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/).withMessage("Password must contain uppercase, lowercase, and a number"),
  validate,
];

const loginValidator = [
  body("email").isEmail().normalizeEmail().withMessage("Valid email is required"),
  body("password").notEmpty().withMessage("Password is required"),
  validate,
];

// ─── Message Validators ────────────────────────────────────────────────────────
const sendMessageValidator = [
  body("message").trim().notEmpty().withMessage("Message cannot be empty")
    .isLength({ max: 4000 }).withMessage("Message cannot exceed 4000 characters"),
  validate,
];

module.exports = { registerValidator, loginValidator, sendMessageValidator };