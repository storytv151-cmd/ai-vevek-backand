"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateReqSchema = void 0;
const joi_1 = __importDefault(require("joi"));
const http_status_codes_1 = require("http-status-codes");
const pick_1 = require("../utility/pick");
const validateReqSchema = (schema) => async (req, res, next) => {
    const validSchema = (0, pick_1.pick)(schema, ["params", "query", "body"]);
    const object = (0, pick_1.pick)(req, Object.keys(validSchema));
    try {
        const { value } = await joi_1.default.compile(validSchema)
            .prefs({ errors: { label: "key" }, abortEarly: false })
            .validateAsync(object);
        Object.assign(req, value);
        return next();
    }
    catch (error) {
        const errorMessage = error.details
            .map((details) => details.message)
            .join(", ");
        return res
            .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
            .json({ message: errorMessage });
    }
};
exports.validateReqSchema = validateReqSchema;
//# sourceMappingURL=validateReqSchema.js.map