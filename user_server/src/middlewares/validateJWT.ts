import { NextFunction } from "express";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";
import { verifyJWT } from "../utility/genJWT";
import { findUser } from "../services/user.service";
import { Request } from "../types/request.types";

export const validateJWT = async (req: Request, _, next: NextFunction) => {
  try {
    const token = req.header("Authorization");
    console.log("Token from header:", token);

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
      console.log("Error in verifying token", error);
      return next(
        new APIError(
          StatusCodes.UNAUTHORIZED,
          "Token is Expired or Invalid. Login Again"
        )
      );
    }

    const user = await findUser({ query: { _id: decode.id } });

    if (!user) {
      return next(
        new APIError(StatusCodes.UNAUTHORIZED, "Unauthorized Request.")
      );
    }

    // Attach user to request
    req.authUser = user;
    req.admin = user.userRole === "ADMIN";

    next();
  } catch (error) {
    next(error); // Pass any unexpected error
  }
};
