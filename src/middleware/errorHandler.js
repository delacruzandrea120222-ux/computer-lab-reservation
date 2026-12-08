
const errorHandler = (error, req, res, next) => {
  console.error("Server Error:", {
    requestId: req.requestId || "N/A",
    message: error.message,
    method: req.method,
    url: req.originalUrl
  });

  if (res.headersSent) {
    return next(error);
  }

  const requestedStatus = error.statusCode || error.status;

  const statusCode =
    Number.isInteger(requestedStatus) &&
    requestedStatus >= 400 &&
    requestedStatus <= 599
      ? requestedStatus
      : 500;

  res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? "Internal server error."
        : error.message,
    requestId: req.requestId || null
  });
};

export default errorHandler;
