import { StatusCodes } from "http-status-codes";
import { Response } from "express";
import { APIError } from "../errors/apiError";

export const errorMiddleware = (
  err: Error | APIError,
  _,
  res: Response,
  __
) => {
  if (err instanceof APIError) {
    return res
      .status(err.statusCode)
      .json({ message: err.message, success: false });
  }

  console.log("Unhandled error:", err);
  // Malformed JSON bodies arrive here from express.json() with status 400.
  if ((err as any)?.type === "entity.parse.failed") {
    return res.status(StatusCodes.BAD_REQUEST).json({ message: "Invalid request body", success: false });
  }
  if ((err as any)?.type === "entity.too.large") {
    return res.status(413).json({ message: "Request is too large", success: false });
  }
  res
    .status(StatusCodes.INTERNAL_SERVER_ERROR)
    .json({ internalError: true, message: "Something went wrong" });
};
