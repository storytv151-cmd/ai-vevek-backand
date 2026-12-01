"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorMiddleware = void 0;
const http_status_codes_1 = require("http-status-codes");
const apiError_1 = require("../errors/apiError");
const errorMiddleware = (err, _, res, __) => {
    console.log(err);
    if (err instanceof apiError_1.APIError) {
        return res
            .status(err.statusCode)
            .json({ message: err.message, success: false });
    }
    res
        .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
        .json({ internalError: true, message: err.message });
};
exports.errorMiddleware = errorMiddleware;
//# sourceMappingURL=errorMiddleware.js.map