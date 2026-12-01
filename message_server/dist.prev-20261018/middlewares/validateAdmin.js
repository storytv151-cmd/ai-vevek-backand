"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateAdmin = void 0;
const http_status_codes_1 = require("http-status-codes");
const validateAdmin = async (req, res, next) => {
    if (!req.admin) {
        res
            .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
            .json({ message: "Unauthorized requests." })
            .end();
        return;
    }
    next();
};
exports.validateAdmin = validateAdmin;
//# sourceMappingURL=validateAdmin.js.map