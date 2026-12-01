import multer, { MulterError } from "multer";
import { Request, Response, NextFunction } from "express";
import { StatusCodes } from "http-status-codes";
import { APIError } from "../errors/apiError";

const storage = multer.memoryStorage(); // Store files in memory instead of on disk

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // Limit file size to 10MB
  },
});

export const filesUpload = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.log("---------- File-Upload Middleware Started ----------");

  upload.array("file", 10)(req, res, (err) => {
    if (err && err instanceof MulterError) {
      console.log("Multer Error in FileUpload Middleware", err);
      return next(
        new APIError(
          StatusCodes.BAD_REQUEST,
          `The error happened in ${err.field} field server expects any media in a "file" field in request/reason: ${err.message}:${err.name}`
        )
      );
    }

    if (err) {
      next(new APIError(StatusCodes.INTERNAL_SERVER_ERROR, err.message));
    }

    req.body = req.body || {};
    //@ts-ignore
    req.body.files = req.files;

    // console.log("files", req.body.files);

    console.log("---------- File-Upload Middleware End ----------");

    next();
  });
};
