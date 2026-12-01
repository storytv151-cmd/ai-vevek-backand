"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyJWT = exports.generateJWT = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const generateJWT = (payload, options) => {
    try {
        const token = jsonwebtoken_1.default.sign(payload, process.env.JWT_SECRET, options);
        return token;
    }
    catch (error) {
        throw new Error(`Error generating JWT: ${error.message}`);
    }
};
exports.generateJWT = generateJWT;
const verifyJWT = (token) => {
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
        return decoded;
    }
    catch (error) {
        throw new Error(`Error verifying JWT: ${error.message}`);
    }
};
exports.verifyJWT = verifyJWT;
//# sourceMappingURL=genJWT.js.map