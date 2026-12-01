import axios from "axios";
import { verifyJWT } from "../utility/genJWT";
import { redisClient } from "../utility/startServer";
import { StatusCodes } from "http-status-codes";
import FormData from "form-data";
require("dotenv").config();

export const getFeedbacksController = async (req: any, res: any) => {
  try {
    const userRes = await axios.get(`${process.env.USER_PORT}/feedback/`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
    });
    return res.status(StatusCodes.OK).json(userRes.data);
  } catch (error) {
    console.error("Error fetching feedbacks:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const createFeedbackController = async (req: any, res: any) => {
  try {
    // console.log("getting data for create user :", req);
    const userRes = await axios.post(
      `${process.env.USER_PORT}/feedback/`,
      req.body,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
      }
    );
    // console.log("Response from create user:", userRes.data);
    // console.log("Response token:", userRes.headers["x-auth-token"]);

    let user = userRes.data;

    return res.status(StatusCodes.CREATED).json(user);
  } catch (error) {
    console.error("Error creating feedback:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};
