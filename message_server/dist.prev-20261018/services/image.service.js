"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllImages = exports.deleteImage = exports.updateImage = exports.createImage = exports.findAllImages = exports.findImage = exports.uploadMediaToS3 = void 0;
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const lib_storage_1 = require("@aws-sdk/lib-storage");
const client_s3_1 = require("@aws-sdk/client-s3");
const mongoose_1 = require("mongoose");
const image_model_1 = require("../models/image.model");
const uploadMediaToS3 = async (bucketName, file, mimetype, originalname) => {
    try {
        if (!file)
            throw new Error("No files to upload");
        const s3 = new client_s3_1.S3({
            endpoint: process.env.S3_END_POINT,
            region: process.env.AWS_REGION,
            credentials: {
                accessKeyId: process.env.AWS_ACCESS_KEY_DO,
                secretAccessKey: process.env.AWS_SECRET_KEY_DO,
            },
        });
        if (!originalname || originalname.includes("octet-stream")) {
            originalname = "image.jpg";
        }
        // Keep object keys URL-safe.
        originalname = originalname.replace(/[^A-Za-z0-9._-]/g, "_").slice(-100);
        const _id = new mongoose_1.Types.ObjectId();
        const uploadedMedia = await new lib_storage_1.Upload({
            client: s3,
            params: {
                // ContentType: mimetype,
                Bucket: process.env.AWS_BUCKET_NAME,
                Key: `${bucketName}/${Date.now() + "_" + _id.toString()}_${originalname}`,
                Body: file,
                ACL: "public-read",
                // Real type, so images/videos display in the browser instead of downloading.
                ContentType: mimetype || "application/octet-stream",
            },
        }).done();
        return {
            _id: _id,
            url: uploadedMedia.Key,
        };
    }
    catch (error) {
        console.log("Error while uploading media to S3", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.uploadMediaToS3 = uploadMediaToS3;
// Find one image
const findImage = async ({ query, populate = [], }) => {
    try {
        const image = await image_model_1.ImageModel.findOne(query).populate(populate).lean();
        return image;
    }
    catch (error) {
        console.log("Error while finding image", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findImage = findImage;
// Find all images
const findAllImages = async ({ query, populate = [], sort = { createdAt: -1 }, }) => {
    try {
        const images = await image_model_1.ImageModel.find(query)
            .populate(populate)
            .sort(sort)
            .lean();
        return images;
    }
    catch (error) {
        console.log("Error while finding images", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllImages = findAllImages;
// Create an image
const createImage = async (data) => {
    try {
        const image = await image_model_1.ImageModel.create(data);
        return image;
    }
    catch (error) {
        console.log("Error while creating image", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createImage = createImage;
// Update an image
const updateImage = async ({ query, update, }) => {
    try {
        const updatedImage = await image_model_1.ImageModel.findOneAndUpdate(query, update, {
            new: true,
        });
        return updatedImage;
    }
    catch (error) {
        console.log("Error while updating image", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateImage = updateImage;
// Delete an image
const deleteImage = async ({ query, }) => {
    try {
        const deletedImage = await image_model_1.ImageModel.deleteOne(query);
        return deletedImage;
    }
    catch (error) {
        console.log("Error while deleting image", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteImage = deleteImage;
// Delete all images
const deleteAllImages = async ({ query, }) => {
    try {
        const deletedImages = await image_model_1.ImageModel.deleteMany(query);
        return deletedImages;
    }
    catch (error) {
        console.log("Error while deleting all images", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllImages = deleteAllImages;
//# sourceMappingURL=image.service.js.map