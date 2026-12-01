"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validate_apple_login = exports.validate_google_login = exports.validate_guest_login = void 0;
const joi_1 = __importDefault(require("joi"));
exports.validate_guest_login = {
    body: joi_1.default.object()
        .keys({
        firstName: joi_1.default.string().optional(),
        lastName: joi_1.default.string().optional(),
        deviceId: joi_1.default.string().required(),
        deviceType: joi_1.default.string().optional(),
        FCMToken: joi_1.default.string().required(),
    })
        .required(),
};
exports.validate_google_login = {
    body: joi_1.default.object()
        .keys({
        firstName: joi_1.default.string().required(),
        lastName: joi_1.default.string().required(),
        email: joi_1.default.string().email().required(),
        firebaseUserId: joi_1.default.string().required(),
        FCMToken: joi_1.default.string().optional(),
        deviceId: joi_1.default.string().optional(),
        deviceType: joi_1.default.string().optional(),
    })
        .required(),
};
exports.validate_apple_login = {
    body: joi_1.default.object()
        .keys({
        firstName: joi_1.default.string().optional().allow(""),
        lastName: joi_1.default.string().optional().allow(""),
        email: joi_1.default.string().email().required().allow(""),
        firebaseUserId: joi_1.default.string().required(),
        FCMToken: joi_1.default.string().optional(),
        deviceId: joi_1.default.string().optional(),
        deviceType: joi_1.default.string().optional(),
    })
        .required(),
};
//# sourceMappingURL=validate.auth.js.map