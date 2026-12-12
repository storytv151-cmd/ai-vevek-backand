import { NextFunction } from "express";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";
import { verifyJWT } from "../utility/genJWT";
import { Request } from "../types/request.types";

export const validateJWT = async (req: Request, _, next: NextFunction) => {
  const token = req.header("Authorization");

  // Pass errors to next() instead of throwing: a throw inside an async middleware
  // becomes an unhandled rejection and crashes the process if it is not caught.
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
  } catch (error) {
    console.log("Error in verifying token", error?.message);
    return next(
      new APIError(StatusCodes.UNAUTHORIZED, "Token is Expired. Login Again")
    );
  }

  // const user = await findUser({ query: { _id: decode.id } });

  // if (!user) {
  //   throw new APIError(StatusCodes.UNAUTHORIZED, "Unauthorized Request.");
  // }

  // ATTACH USER OBJECT IN REQ OBJECT FOR FURTHER USE IN CONTROLLERS
  // req.authUser = user;

  // ATTACH ADMIN FLAG IN REQ OBJECT FOR FURTHER USE IN CONTROLLERS
  // req.admin = user.userRole === "ADMIN";

  next();
};
