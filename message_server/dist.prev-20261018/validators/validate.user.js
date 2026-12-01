"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validate_get_country_of_user = exports.validate_get_user = exports.validate_profileImage_user = exports.validate_update_user = void 0;
const joi_1 = __importDefault(require("joi"));
const custom_1 = require("./custom");
exports.validate_update_user = {
    body: joi_1.default.object()
        .keys({
        firstName: joi_1.default.string().optional(),
        lastName: joi_1.default.string().optional(),
        email: joi_1.default.string().optional(),
    })
        .required(),
};
exports.validate_profileImage_user = {
    body: joi_1.default.object({
        profileImage: joi_1.default.object({
            mimetype: joi_1.default.string()
                .valid("image/jpeg", "image/png", "image/gif")
                .required(),
            size: joi_1.default.number()
                .max(5 * 1024 * 1024) // 5MB limit
                .required(),
        }).required(),
    }).required(),
};
exports.validate_get_user = {
    params: joi_1.default.object()
        .keys({
        chatSessionsId: joi_1.default.custom(custom_1.Joi_ObjectId).required(),
    })
        .required(),
};
exports.validate_get_country_of_user = {
    body: joi_1.default.object({
        ip: joi_1.default.string().required(),
    }).required(),
};
//# sourceMappingURL=validate.user.js.map