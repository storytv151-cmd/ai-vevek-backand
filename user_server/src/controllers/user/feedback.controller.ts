import { Response } from "express";
import { FeedbackModel } from "../../models/feedback.model";
import { Request } from "../../types/request.types";
import { StatusCodes } from "http-status-codes";
import axios from "axios";
import { updateUser } from "../../services/user.service";

const getRequestIPAddress = async (IP: string) => {
  try {
    const location = await axios.get(`http://ip-api.com/json/${IP}`);
    return location.data;
  } catch (error) {
    console.log(error);
    console.log("Error in getting IP address", IP);
  }
};

export const createFeedbackController = async (req: Request, res: Response) => {
  const user = req.authUser._id.toString();
  const payload = req.body;
  let location = {};
  if (payload.ip) {
    location = await getRequestIPAddress(payload.ip);
  }

  const feedback = await FeedbackModel.create({
    ...payload,
    // email: req.authUser.email,
    userId: user,
    location,
  });

  if (req.authUser.isFeedback == false) {
    await updateUser({ query: { _id: user }, update: { isFeedback: true } });
  }

  return res.status(StatusCodes.OK).json({
    data: feedback,
    message: "Feedback created successfully",
    success: true,
  });
};

export const getFeedbackController = async (req: Request, res: Response) => {
  const user = req.authUser._id.toString();
  const existingFeedback = await FeedbackModel.findOne({ userId: user }).lean();

  return res.status(StatusCodes.OK).json({
    data: existingFeedback || {},
    success: true,
  });
};
