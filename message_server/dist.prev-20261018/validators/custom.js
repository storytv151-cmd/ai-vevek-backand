"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.valiadte_param_id = exports.Joi_ObjectId = void 0;
const joi_1 = __importDefault(require("joi"));
const Joi_ObjectId = (value, helpers) => {
    if (!value.match(/^[0-9a-fA-F]{24}$/)) {
        return helpers.message('"{{#label}}" must be a valid DB id.');
    }
    return value;
};
exports.Joi_ObjectId = Joi_ObjectId;
exports.valiadte_param_id = {
    params: joi_1.default.object()
        .keys({
        id: joi_1.default.custom(exports.Joi_ObjectId).required(),
    })
        .required(),
};
//# sourceMappingURL=custom.js.map