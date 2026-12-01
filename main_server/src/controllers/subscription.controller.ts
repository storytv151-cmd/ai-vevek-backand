import axios from "axios";
import { StatusCodes } from "http-status-codes";

export const createSubscriptionController = async (req: any, res: any) => {
  try {
    const sub = await axios.post(
      `${process.env.USER_PORT}/subscription/purchase-Subscription`,
      req.body,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
      }
    );

    let data = sub.data;

    return res.status(StatusCodes.CREATED).json(data);
  } catch (error) {
    console.error("Error creating guest user:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};
