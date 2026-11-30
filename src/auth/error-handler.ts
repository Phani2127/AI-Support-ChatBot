import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError } from "./errors.js";

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ success: false, message: "Not found." });
};

/** Consistent JSON errors; internal details are logged, never sent. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof HttpError) {
    res.status(error.status).json({
      success: false,
      message: error.message,
      ...(error.details ? { errors: error.details } : {}),
    });
    return;
  }

  // body-parser errors (malformed JSON, payload too large)
  const status = (error as { status?: number })?.status;
  if (status === 400 || status === 413) {
    res.status(status).json({
      success: false,
      message: status === 413 ? "Request body too large." : "Invalid request body.",
    });
    return;
  }

  console.error("Unhandled error:", error);
  res.status(500).json({ success: false, message: "Internal server error." });
};
