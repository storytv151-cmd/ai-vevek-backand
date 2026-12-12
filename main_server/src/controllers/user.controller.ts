import axios from "axios";
import { verifyJWT } from "../utility/genJWT";
import { redisClient } from "../utility/startServer";
import { StatusCodes } from "http-status-codes";
import FormData from "form-data";
require("dotenv").config();

export const getUsersController = async (req: any, res: any) => {
  try {
    let token = req.headers.authorization;
    // let decode = verifyJWT(token);
    // if (decode && decode.id) {
    //   // console.log("User is authenticated:", decode);

    //   let key = `user:${decode.id}`;
    //   if (await redisClient.exists(key)) {
    //     let data = await redisClient.get(key);

    //     let user = JSON.parse(data);

    //     return res
    //       .status(StatusCodes.OK)
    //       .json({ data: user, message: "User fetched successfully" });
    //   }
    // }

    const userRes = await axios.get(`${process.env.USER_PORT}/user/`, {
      headers: {
        Authorization: token,
      },
    });
    return res.status(StatusCodes.OK).json(userRes.data);
  } catch (error) {
    console.error("Error fetching users:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getUsersSubscriptionController = async (req: any, res: any) => {
  try {
    let token = req.headers.authorization;
    // let decode = verifyJWT(token);
    // if (decode && decode.id) {
    //   // console.log("User is authenticated:", decode);

    //   let key = `user:${decode.id}`;
    //   if (await redisClient.exists(key)) {
    //     let data = await redisClient.get(key);

    //     let user = JSON.parse(data);

    //     return res
    //       .status(StatusCodes.OK)
    //       .json({ data: user, message: "User fetched successfully" });
    //   }
    // }

    const userRes = await axios.get(
      `${process.env.USER_PORT}/user/subscription`,
      {
        headers: {
          Authorization: token,
        },
        params: req.query || {},
      }
    );
    return res.status(StatusCodes.OK).json(userRes.data);
  } catch (error) {
    console.error("Error fetching users:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const createGuestUserController = async (req: any, res: any) => {
  try {
    // console.log("getting data for create user :", req);
    const userRes = await axios.post(
      `${process.env.USER_PORT}/auth/guest`,
      req.body
    );
    // console.log("Response from create user:", userRes.data);
    // console.log("Response token:", userRes.headers["x-auth-token"]);

    let token = userRes.headers["x-auth-token"];
    let user = userRes.data;

    return res
      .status(StatusCodes.CREATED)
      .set("x-auth-token", token)
      .json(user);
  } catch (error) {
    console.error("Error creating guest user:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const createGoogleUserController = async (req: any, res: any) => {
  try {
    // console.log("getting data for create user :", req);
    const userRes = await axios.post(
      `${process.env.USER_PORT}/auth/google`,
      req.body,
      {
        headers: {
          "google-id-token": req.headers["google-id-token"],
        },
      }
    );
    let token = userRes.headers["x-auth-token"];
    let user = userRes.data;

    return res
      .status(StatusCodes.CREATED)
      .set("x-auth-token", token)
      .json(user);
  } catch (error) {
    console.error("Error creating Google user:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

// Email + password login: forward to user_server and pass its status, body and
// x-auth-token header through unchanged (200 / 400 / 409 / 500).
export const emailAuthController = async (
  action: "signup" | "login",
  req: any,
  res: any
) => {
  try {
    const userRes = await axios.post(
      `${process.env.USER_PORT}/auth/email/${action}`,
      req.body,
      { validateStatus: () => true }
    );
    const token = userRes.headers["x-auth-token"];
    if (token) res.set("x-auth-token", token);
    return res.status(userRes.status).json(userRes.data);
  } catch (error) {
    console.error(`Error in email ${action}:`, error?.message);
    return res.status(500).json({
      success: false,
      message: "Something happened wrong try again after sometime.",
    });
  }
};

export const createAppleUserController = async (req: any, res: any) => {
  try {
    // console.log("getting data for create user :", req);
    const userRes = await axios.post(
      `${process.env.USER_PORT}/auth/apple`,
      req.body,
      {
        headers: {
          "apple-id-token": req.headers["apple-id-token"],
        },
      }
    );

    let token = userRes.headers["x-auth-token"];
    let user = userRes.data;

    return res
      .status(StatusCodes.CREATED)
      .set("x-auth-token", token)
      .json(user);
  } catch (error) {
    console.error("Error creating Apple user:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const logoutUserController = async (req: any, res: any) => {
  try {
    console.log("=-=-=", req.headers.authorization);

    await axios.post(
      `${process.env.USER_PORT}/auth/logout`,
      {},
      {
        headers: {
          Authorization: req.headers.authorization,
        },
      }
    );

    return res
      .status(StatusCodes.OK)
      .json({ message: "User logged out successfully" });
  } catch (error) {
    console.error("Error logging out user:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const deleteAccountController = async (req: any, res: any) => {
  try {
    await axios.delete(`${process.env.USER_PORT}/user/delete-account`, {
      headers: {
        Authorization: req.headers.authorization,
      },
    });

    return res
      .status(StatusCodes.OK)
      .json({ message: "User account deleted successfully" });
  } catch (error) {
    console.error("Error deleting user account:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const uploadMediaController = async (req: any, res: any) => {
  try {
    const form = new FormData();

    // if file comes from client upload through main service
    form.append("file", req.file.buffer, {
      filename: req.file.originalname,
      contentType: req.file.mimetype,
    });

    const response = await axios.post(`${process.env.USER_PORT}/upload`, form, {
      headers: {
        ...form.getHeaders(),
        Authorization: req.headers.authorization,
      },
    });

    return res.status(StatusCodes.OK).json(response.data);
  } catch (error: any) {
    console.error("Error uploading media:", error?.response?.data || error);
    return res.status(error?.status || 500).json({
      error: error?.response?.data?.message || "Upload failed",
    });
  }
};

export const userRequestForFeaturesController = async (req: any, res: any) => {
  try {
    // console.log("getting data for create user :", req);
    const userRes = await axios.post(
      `${process.env.USER_PORT}/user/request-for-feature`,
      req.body,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
      }
    );
    // console.log("Response from create user:", userRes.data);
    // console.log("Response token:", userRes.headers["x-auth-token"]);

    let token = userRes.headers["x-auth-token"];
    let user = userRes.data;

    return res
      .status(StatusCodes.CREATED)
      .set("x-auth-token", token)
      .json(user);
  } catch (error) {
    console.error("Error creating guest user:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};
