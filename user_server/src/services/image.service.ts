import { ClientSession, FilterQuery, SortOrder } from "mongoose";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";
import { Upload } from "@aws-sdk/lib-storage";
import { S3 } from "@aws-sdk/client-s3";
import { Types } from "mongoose";
import { ImageModel } from "../models/image.model";
import { IImage } from "../types/model.types";

export const uploadMediaToS3 = async (
  bucketName: string,
  file: Buffer,
  mimetype: string,
  originalname?: string
) => {
  try {
    if (!file) throw new Error("No files to upload");

    const s3 = new S3({
      endpoint: process.env.S3_END_POINT,
      region: process.env.AWS_REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_DO,
        secretAccessKey: process.env.AWS_SECRET_KEY_DO,
      },
    });

    if (originalname.includes("octet-stream")) {
      console.log("Original name is octet-stream", originalname);

      originalname = "image.jpg";
    }

    const _id = new Types.ObjectId();
    const uploadedMedia = await new Upload({
      client: s3,
      params: {
        // ContentType: mimetype,
        Bucket: process.env.AWS_BUCKET_NAME,
        Key: `${bucketName}/${
          Date.now() + "_" + _id.toString()
        }_${originalname}`,
        Body: file,
        ACL: "public-read",
        ContentType: "application/octet-stream",
      },
    }).done();

    return {
      _id: _id,
      url: uploadedMedia.Key,
    };
  } catch (error) {
    console.log("Error while uploading media to S3", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

type UpdateOperators<T> = {
  $set?: Partial<T>;
  $inc?: Partial<Record<keyof T, number>>;
  $push?: Partial<Record<keyof T, any>>;
  $pull?: Partial<Record<keyof T, any>>;
  $unset?: Partial<Record<keyof T, any>>;
};

// Find one image
export const findImage = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IImage>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const image = await ImageModel.findOne(query).populate(populate).lean();
    return image;
  } catch (error) {
    console.log("Error while finding image", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Find all images
export const findAllImages = async ({
  query,
  populate = [],
  sort = { createdAt: -1 },
}: {
  query: FilterQuery<IImage>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  sort?: { [key: string]: SortOrder };
}) => {
  try {
    const images = await ImageModel.find(query)
      .populate(populate)
      .sort(sort)
      .lean();
    return images;
  } catch (error) {
    console.log("Error while finding images", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Create an image
export const createImage = async (data: IImage) => {
  try {
    const image = await ImageModel.create(data);
    return image;
  } catch (error) {
    console.log("Error while creating image", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Update an image
export const updateImage = async ({
  query,
  update,
}: {
  query: FilterQuery<IImage>;
  update: Partial<IImage> & UpdateOperators<IImage>;
}) => {
  try {
    const updatedImage = await ImageModel.findOneAndUpdate(query, update, {
      new: true,
    });
    return updatedImage;
  } catch (error) {
    console.log("Error while updating image", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Delete an image
export const deleteImage = async ({
  query,
}: {
  query: FilterQuery<IImage>;
}) => {
  try {
    const deletedImage = await ImageModel.deleteOne(query);
    return deletedImage;
  } catch (error) {
    console.log("Error while deleting image", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

// Delete all images
export const deleteAllImages = async ({
  query,
}: {
  query: FilterQuery<IImage>;
}) => {
  try {
    const deletedImages = await ImageModel.deleteMany(query);
    return deletedImages;
  } catch (error) {
    console.log("Error while deleting all images", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const saveMediaInDB = async (media: IImage) => {
  try {
    const m = await ImageModel.create(media);
    return m.toObject();
  } catch (error) {
    console.error("Error saving media:", error);
    throw new Error(`Error saving media: ${error.message}`);
  }
};
