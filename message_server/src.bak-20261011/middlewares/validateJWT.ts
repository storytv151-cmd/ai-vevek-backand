import { NextFunction } from "express";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";
import { verifyJWT } from "../utility/genJWT";
import { Request } from "../types/request.types";
import axios from "axios";
import { redisClient } from "../utility/startServer";

export const validateJWT = async (req: Request, _, next: NextFunction) => {
  try {
    const token = req.header("Authorization");

    console.log("Incoming token:", token);
    if (!token) {
      return next(
        new APIError(
          StatusCodes.UNAUTHORIZED,
          "Token Not Found. Unauthorized Request. Login Again"
        )
      );
    }

    let decode: any;
    try {
      decode = verifyJWT(token);
      console.log("Decoded JWT:", decode);
    } catch (error) {
      console.log("Error in verifying token", error);
      return next(
        new APIError(
          StatusCodes.UNAUTHORIZED,
          "Token is Expired or Invalid. Login Again"
        )
      );
    }

    // console.log("Decoded JWT:", decode.id);

    let key = `user:${decode.id}`;
    let data = await redisClient.get(key);

    let user;
    if (data) {
      user = JSON.parse(data);
    } else {
      let response = await axios.get(
        `http://localhost:${process.env.USER_PORT}/user/`,
        {
          headers: {
            Authorization: token,
          },
        }
      );
      user = response.data.data;
    }

    if (!user) {
      return next(
        new APIError(StatusCodes.UNAUTHORIZED, "Unauthorized Request.")
      );
    }

    // ATTACH USER OBJECT IN REQ OBJECT FOR FURTHER USE IN CONTROLLERS
    req.authUser = user;

    // ATTACH ADMIN FLAG IN REQ OBJECT FOR FURTHER USE IN CONTROLLERS
    req.admin = user.userRole === "ADMIN";

    next();
  } catch (error) {
    next(error); // Pass any unexpected error
  }
};
