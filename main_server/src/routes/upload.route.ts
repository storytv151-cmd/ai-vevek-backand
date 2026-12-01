import express, { Response } from "express";
import { filesUpload } from "../middlewares/fileUpload";
import { Request } from "../types/request.types";
import { uploadMediaToS3, saveMediaInDB } from "../services/image.service";
import { StatusCodes } from "http-status-codes";
import { redisClient, redisClientDuplicate } from "../utility/startServer";

export const uploadRouter = express.Router();

uploadRouter.post(
  "/media",
  filesUpload,
  async (req: Request, res: Response) => {
    try {
      const file = Array.isArray(req.files)
        ? req.files?.[0]
        : req.files?.["file"]?.[0];

      if (file) {
        console.log("Uploading media:-----", file);
        const { _id, url } = await uploadMediaToS3(
          "media",
          file.buffer,
          file.mimetype,
          file.originalname
        );
        console.log("Uploaded media to S3: ", url, " ", _id);

        // let media = await saveMediaInDB({
        //   userText: file.mimetype,
        //   description: "",
        //   url: url,
        //   title: file.originalname,
        //   _id: _id,
        // });

        //         await redisClientDuplicate.subscribe(
        //           "media-upload-subscribed",
        //           async (data) => {
        //             console.log("Received data from memorable server:", data);

        //             console.log("Saved media in DB: ", JSON.parse(data));
        // //
        //             // await redisClientDuplicate.unsubscribe("media-upload-subscribed");

        //           }
        //         );
        res.status(StatusCodes.OK).json({
          message: "Media uploaded successfully",
          data: {
            userText: file.mimetype,
            description: "",
            url: url,
            title: file.originalname,
            _id: _id,
          },
          success: true,
        });

        await redisClient.publish(
          "media-upload-publish",
          JSON.stringify({
            userText: file.mimetype,
            description: "",
            url: url,
            title: file.originalname,
            _id: _id,
          })
        );

        return;
      }
    } catch (error) {
      return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        message: "Internal Server Error, cannot upload media",
        success: false,
      });
    }
  }
);

uploadRouter.post(
  "/multi-media",
  filesUpload, // multer middleware
  async (req: Request, res: Response) => {
    try {
      const files = Array.isArray(req.files) ? req.files : req.files?.["file"];
      console.log(files, "----------");

      if (!files || files.length === 0) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          message: "No files uploaded",
          success: false,
        });
      }

      // ---------- 1) Upload all files to S3 ----------
      const uploadedMedia = await Promise.all(
        files.map(async (file: any) => {
          const { _id, url } = await uploadMediaToS3(
            "media",
            file.buffer,
            file.mimetype,
            file.originalname
          );

          return {
            userText: file.mimetype,
            description: "",
            url,
            title: file.originalname,
            _id,
          };
        })
      );

      // ---------- 2) SEND RESPONSE FIRST ----------
      res.status(StatusCodes.OK).json({
        message: "Media uploaded successfully",
        data: uploadedMedia,
        success: true,
      });

      // ---------- 3) AFTER RESPONSE: store + publish ----------
      (async () => {
        try {
          // save in db
          // await saveMediaInDbMany(uploadedMedia);

          // publish to redis
          await redisClient.publish(
            "media-upload-publish",
            JSON.stringify(uploadedMedia)
          );

          console.log("Published to redis & stored in DB");
        } catch (err) {
          console.error("Background error:", err);
        }
      })();

      return;
    } catch (error) {
      console.error(error);
      return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        message: "Internal Server Error, cannot upload media",
        success: false,
      });
    }
  }
);
