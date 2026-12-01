"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorMiddleware = void 0;
const http_status_codes_1 = require("http-status-codes");
const apiError_1 = require("../errors/apiError");
const errorMiddleware = (err, _, res, __) => {
    if (err instanceof apiError_1.APIError) {
        return res
            .status(err.statusCode)
            .json({ message: err.message, success: false });
    }
    console.log("Unhandled error:", err);
    // Malformed JSON bodies arrive here from express.json() with status 400.
    if (err?.type === "entity.parse.failed") {
        return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({ message: "Invalid request body", success: false });
    }
    if (err?.type === "entity.too.large") {
        return res.status(413).json({ message: "Request is too large", success: false });
    }
    res
        .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
        .json({ internalError: true, message: "Something went wrong" });
};
exports.errorMiddleware = errorMiddleware;
//# sourceMappingURL=errorMiddleware.js.map