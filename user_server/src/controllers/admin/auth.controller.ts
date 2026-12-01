import axios from "axios";
import { StatusCodes } from "http-status-codes";
import { generateJWT } from "../../utility/genJWT";
import { Request, Response } from "express";
import { APIError } from "../../errors/apiError";
import { createUser, findUser } from "../../services/user.service";
import { AES, enc } from "crypto-js";

export const registerController = async (req: Request, res: Response) => {
  const payload = req.body;

  let checkUserName = await findUser({ query: { userName: payload.userName } });
  if (checkUserName) {
    throw new APIError(StatusCodes.BAD_REQUEST, "Username is already exists.");
  }

  let checkEmail = await findUser({ query: { email: payload.email } });
  if (checkEmail) {
    throw new APIError(StatusCodes.BAD_REQUEST, "Email is already exists.");
  }

  let password = AES.encrypt(payload.password, process.env.AES_KEY).toString();

  const user = await createUser({ ...payload, userRole: "ADMIN", password });
  const token = generateJWT({ id: user._id.toString() });
  console.log("register token =====>>", token);

  res
    .status(StatusCodes.CREATED)
    .set({ "x-auth-token": token })
    .json({ message: "User registered successfully", success: true });
};

export const loginController = async (req: Request, res: Response) => {
  const payload = req.body;

  let user = await findUser({ query: { email: payload.email } });

  if (!user) {
    throw new APIError(StatusCodes.BAD_REQUEST, "User not found.");
  }
  console.log("AES_KEY:", process.env.AES_KEY);
  console.log("Encrypted Password:", user.password);

  let password = AES.decrypt(user.password, process.env.AES_KEY).toString(
    enc.Utf8
  );

  if (password !== payload.password) {
    throw new APIError(StatusCodes.BAD_REQUEST, "Password is incorrect.");
  }

  const token = generateJWT({ id: user._id.toString() });

  res
    .status(StatusCodes.OK)
    .set({ "x-auth-token": token })
    .json({ message: "User logged in successfully", success: true });
};
