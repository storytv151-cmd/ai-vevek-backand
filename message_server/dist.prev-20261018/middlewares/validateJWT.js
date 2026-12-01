"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateJWT = void 0;
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const genJWT_1 = require("../utility/genJWT");
const axios_1 = __importDefault(require("axios"));
const startServer_1 = require("../utility/startServer");
const validateJWT = async (req, _, next) => {
    try {
        const token = req.header("Authorization");
        if (!token) {
            return next(new apiError_1.APIError(http_status_codes_1.StatusCodes.UNAUTHORIZED, "Token Not Found. Unauthorized Request. Login Again"));
        }
        let decode;
        try {
            decode = (0, genJWT_1.verifyJWT)(token);
        }
        catch (error) {
            console.log("Error in verifying token:", error?.message);
            return next(new apiError_1.APIError(http_status_codes_1.StatusCodes.UNAUTHORIZED, "Token is Expired or Invalid. Login Again"));
        }
        // console.log("Decoded JWT:", decode.id);
        let key = `user:${decode.id}`;
        let data = await startServer_1.redisClient.get(key);
        let user;
        if (data) {
            user = JSON.parse(data);
        }
        else {
            let response = await axios_1.default.get(`http://localhost:${process.env.USER_PORT}/user/`, {
                headers: {
                    Authorization: token,
                },
                timeout: 10000,
            });
            user = response.data.data;
        }
        if (!user) {
            return next(new apiError_1.APIError(http_status_codes_1.StatusCodes.UNAUTHORIZED, "Unauthorized Request."));
        }
        // ATTACH USER OBJECT IN REQ OBJECT FOR FURTHER USE IN CONTROLLERS
        req.authUser = user;
        // ATTACH ADMIN FLAG IN REQ OBJECT FOR FURTHER USE IN CONTROLLERS
        req.admin = user.userRole === "ADMIN";
        next();
    }
    catch (error) {
        // The user service rejected the token: that's an auth failure, not a 500.
        if (error?.response?.status === 401 || error?.response?.status === 403) {
            return next(new apiError_1.APIError(http_status_codes_1.StatusCodes.UNAUTHORIZED, "Unauthorized Request."));
        }
        console.log("Error while validating user:", error?.message);
        next(new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, "Could not validate user"));
    }
};
exports.validateJWT = validateJWT;
//# sourceMappingURL=validateJWT.js.map