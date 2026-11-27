export class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const ensure = (condition, status, message) => { if (!condition) throw new AppError(status, message); };
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  let message = error.message;
  if (error.code === 'ER_DUP_ENTRY') { status = 409; message = 'That email, phone, register number, username or department is already in use.'; }
  if (error.code === 'LIMIT_FILE_SIZE') { status = 413; message = 'Choose a profile photo smaller than 2 MB.'; }
  else if (error.name === 'MulterError') { status = 400; message = 'Upload one JPG or PNG profile photo.'; }
  if (error.type === 'entity.parse.failed') { status = 400; message = 'Invalid JSON request.'; }
  if (status >= 500) {
    console.error(`[${req.requestId}] ${error.code || error.name}: ${error.message}`);
    message = status === 503 ? 'The delivery or database service is unavailable. Please try again shortly.' : 'Something went wrong. Please try again.';
  }
  res.status(status).json({ message, requestId: req.requestId });
}
