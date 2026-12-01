import { Response } from "express";
import { Request } from "../types/request.types";
import { StatusCodes } from "http-status-codes";
import { sendNotification } from "../helper/notification";

export const sendNotificationController = async (
  req: Request,
  res: Response
) => {
  try {
    const payload = req.body;

    let notificationObj = {
      tokens: [payload.fcmToken],
      notification: {
        title: payload.title,
        body: payload.body,
      },
      data: {
        type: "Remember",
      },
    };

    await sendNotification(notificationObj);

    res
      .status(StatusCodes.OK)
      .json({ message: "Notification sent successfully" });
  } catch (error) {
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to send notification" });
  }
};
