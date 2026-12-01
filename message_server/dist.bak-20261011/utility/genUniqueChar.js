"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.genNumericId = void 0;
const { customAlphabet } = require("nanoid");
// Define the alphabet containing only numbers
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
// Define the function to generate IDs
exports.genNumericId = customAlphabet(alphabet, 11);
//# sourceMappingURL=genUniqueChar.js.map