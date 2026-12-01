import express, { Response } from "express";
import { filesUpload } from "../middlewares/fileUpload";
import { Request } from "../types/request.types";
import { saveMediaInDB, uploadMediaToS3 } from "../services/image.service";
import { StatusCodes } from "http-status-codes";

export const upload_router = express.Router();

upload_router.post("/", filesUpload, async (req: Request, res: Response) => {
  try {
    const file = Array.isArray(req.files)
      ? req.files?.[0]
      : (req.files?.["file"]?.[0] as Express.Multer.File);

    if (file) {
      const { _id, url } = await uploadMediaToS3(
        "media",
        file.buffer,
        file.mimetype,
        file.originalname
      );
      const media = await saveMediaInDB({
        userText: file.mimetype,
        description: "",
        url: url,
        title: file.originalname,
        _id: _id,
      });
      return res.status(StatusCodes.OK).json({
        message: "Media uploaded successfully",
        data: media,
        success: true,
      });
    }
  } catch (error) {
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Internal Server Error, cannot upload media",
      success: false,
    });
  }
});
