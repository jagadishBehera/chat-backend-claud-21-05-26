/**
 * Send a standardised success response
 */
const sendSuccess = (res, { data = null, message = "Success", statusCode = 200, meta = null } = {}) => {
  const payload = { success: true, message };
  if (data !== null) payload.data = data;
  if (meta !== null) payload.meta = meta;
  return res.status(statusCode).json(payload);
};

/**
 * Send a standardised error response
 */
const sendError = (res, { message = "Something went wrong", statusCode = 500, errors = null } = {}) => {
  const payload = { success: false, message };
  if (errors !== null) payload.errors = errors;
  return res.status(statusCode).json(payload);
};

module.exports = { sendSuccess, sendError };