"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.filesUpload = void 0;
const multer_1 = __importStar(require("multer"));
const http_status_codes_1 = require("http-status-codes");
const apiError_1 = require("../errors/apiError");
const storage = multer_1.default.memoryStorage(); // Store files in memory instead of on disk
const upload = (0, multer_1.default)({
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024, // Limit file size to 10MB
    },
});
const filesUpload = (req, res, next) => {
    console.log("---------- File-Upload Middleware Started ----------");
    upload.array("file", 10)(req, res, (err) => {
        if (err && err instanceof multer_1.MulterError) {
            console.log("Multer Error in FileUpload Middleware", err);
            return next(new apiError_1.APIError(http_status_codes_1.StatusCodes.BAD_REQUEST, `The error happened in ${err.field} field server expects any media in a "file" field in request/reason: ${err.message}:${err.name}`));
        }
        if (err) {
            next(new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, err.message));
        }
        req.body = req.body || {};
        req.body.files = req.files;
        console.log("files", req.body.files);
        console.log("---------- File-Upload Middleware End ----------");
        next();
    });
};
exports.filesUpload = filesUpload;
//# sourceMappingURL=fileUpload.js.map