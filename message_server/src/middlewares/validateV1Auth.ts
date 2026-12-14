import { NextFunction, Response } from "express";
import axios from "axios";
import jwt from "jsonwebtoken";
import { Request } from "../types/request.types";

// Login check of the /v1 routes. It accepts the same login token as the older routes (same secret, same
// user lookup as validateJWT), with two differences that only apply here:
//   - the header may be "Authorization: Bearer <token>" or "Authorization: <token>";
//   - each cause of a 401 has its own `reason` and message, and is logged.
// The older routes keep using validateJWT unchanged.

export type V1AuthReason = "TOKEN_MISSING" | "TOKEN_EXPIRED" | "TOKEN_INVALID" | "USER_NOT_FOUND";

export class V1AuthError extends Error {
  statusCode: number;
  reason: V1AuthReason | "AUTH_UNAVAILABLE";

  constructor(statusCode: number, reason: V1AuthReason | "AUTH_UNAVAILABLE", message: string) {
    super(message);
    this.statusCode = statusCode;
    this.reason = reason;
  }
}

const MESSAGES: Record<V1AuthReason, string> = {
  TOKEN_MISSING: "Token Not Found. Unauthorized Request. Login Again",
  TOKEN_EXPIRED: "Token is Expired. Login Again",
  TOKEN_INVALID: "Token is Invalid. Login Again",
  USER_NOT_FOUND: "User not found for this token. Login Again",
};

// "Bearer <token>" (any case, any spacing) or the bare token.
export const tokenFromHeader = (header: string | undefined) => {
  const value = (header || "").trim();
  const bearer = /^Bearer\s+(.+)$/i.exec(value);
  return { token: (bearer ? bearer[1] : value).trim(), scheme: bearer ? "bearer" : "bare" };
};

// Where the user of a verified token comes from: the cached user in Redis, else the user service.
// Replaceable for tests.
export const v1AuthDeps = {
  findUser: async (userId: string, token: string): Promise<any> => {
    const { redisClient } = require("../utility/startServer");
    const cached = await redisClient.get(`user:${userId}`);
    if (cached) return JSON.parse(cached);
    try {
      const response = await axios.get(`http://localhost:${process.env.USER_PORT}/user/`, {
        headers: { Authorization: token }, // the user service takes the bare token
        timeout: 10000,
      });
      return response.data.data;
    } catch (error: any) {
      // The user service says no for this token: the user is gone (deleted account).
      if ([401, 403, 404].includes(error?.response?.status)) return null;
      throw error;
    }
  },
};

export const validateV1Auth = async (req: Request, _res: Response, next: NextFunction) => {
  const where = `${req.method} ${req.baseUrl}${req.path}`;
  const reject = (reason: V1AuthReason, detail: string, scheme: string) => {
    console.log(`[v1-auth] 401 reason=${reason} detail="${detail}" header=${scheme} ${where}`);
    next(new V1AuthError(401, reason, MESSAGES[reason]));
  };

  const { token, scheme } = tokenFromHeader(req.header("Authorization"));
  if (!token) return reject("TOKEN_MISSING", "no Authorization header", scheme);

  let decoded: any;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error: any) {
    // jsonwebtoken: TokenExpiredError, or JsonWebTokenError (malformed, invalid signature, ...).
    return reject(error?.name === "TokenExpiredError" ? "TOKEN_EXPIRED" : "TOKEN_INVALID", error?.message || "verify failed", scheme);
  }
  if (!decoded?.id) return reject("TOKEN_INVALID", "token has no user id", scheme);

  try {
    const user = await v1AuthDeps.findUser(String(decoded.id), token);
    if (!user) return reject("USER_NOT_FOUND", `no user ${decoded.id}`, scheme);
    req.authUser = user;
    req.admin = user.userRole === "ADMIN";
    next();
  } catch (error: any) {
    // Not the token's fault: Redis or the user service did not answer.
    console.log(`[v1-auth] 503 could not load the user: ${error?.message} ${where}`);
    next(new V1AuthError(503, "AUTH_UNAVAILABLE", "Could not check your login right now. Please try again."));
  }
};
