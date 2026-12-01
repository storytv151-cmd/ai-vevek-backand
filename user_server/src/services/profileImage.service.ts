import { ClientSession, FilterQuery, SortOrder, Types } from "mongoose";
import { ProfileImageModel } from "../models/profileImage.model";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";
import { IProfileImage } from "../types/model.types";
import { updateUser } from "./user.service";

type UpdateOperators<T> = {
  $set?: Partial<T>;
  $inc?: Partial<Record<keyof T, number>>;
  $push?: Partial<Record<keyof T, any>>;
  $pull?: Partial<Record<keyof T, any>>;
  $unset?: Partial<Record<keyof T, any>>;
};

export const findProfileImage = async ({
  query,
  populate = [],
}: {
  query: FilterQuery<IProfileImage>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
}) => {
  try {
    const profileImage = await ProfileImageModel.findOne(query)
      .populate(populate)
      .lean();
    return profileImage;
  } catch (error) {
    console.log("Error while finding profile image", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const saveProfileImageToDB = async ({
  user,
  url,
}: {
  user: Types.ObjectId;
  url: string;
}) => {
  try {
    let p;
    const isProfileImageExists = await findProfileImage({
      query: { user },
    });

    if (isProfileImageExists) {
      p = await updateProfileImage({
        query: { user },
        update: { url },
      });
      console.log("Profile ----->>", p);
    } else {
      p = await createProfileImage({ user, url });
      console.log("userrrrrr update---->>", p);

      await updateUser({
        query: { _id: user },
        update: { profileImage: p._id },
      });
    }

    return p;
  } catch (error) {
    console.log("Error while saving profile image to DB", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const saveBgImageToDB = async ({
  user,
  bgImage,
}: {
  user: Types.ObjectId;
  bgImage: string;
}) => {
  try {
    let p;
    const isProfileImageExists = await findProfileImage({
      query: { user },
    });

    if (isProfileImageExists) {
      p = await updateProfileImage({
        query: { user },
        update: { bgImage },
      });
    } else {
      throw new APIError(
        StatusCodes.NOT_FOUND,
        "Profile image not found. Please upload profile image first."
      );
    }

    return p;
  } catch (error) {
    console.log("Error while saving profile image to DB", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const findAllProfileImages = async ({
  query,
  populate = [],
  sort = { createdAt: -1 },
}: {
  query: FilterQuery<IProfileImage>;
  populate?: {
    path: string;
    select?: string;
    populate?: { path: string; select?: string };
  }[];
  sort?: { [key: string]: SortOrder };
}) => {
  try {
    const profileImages = await ProfileImageModel.find(query)
      .populate(populate)
      .sort(sort)
      .lean();
    return profileImages;
  } catch (error) {
    console.log("Error while finding profile images", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const createProfileImage = async (data: IProfileImage) => {
  try {
    const profileImage = await ProfileImageModel.create(data);
    return profileImage;
  } catch (error) {
    console.log("Error while creating profile image", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const updateProfileImage = async ({
  query,
  update,
}: {
  query: FilterQuery<IProfileImage>;
  update: Partial<IProfileImage> & UpdateOperators<IProfileImage>;
}) => {
  try {
    const updatedProfileImage = await ProfileImageModel.findOneAndUpdate(
      query,
      update,
      { new: true }
    );
    return updatedProfileImage;
  } catch (error) {
    console.log("Error while updating profile image", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteProfileImage = async ({
  query,
}: {
  query: FilterQuery<IProfileImage>;
}) => {
  try {
    const deletedProfileImage = await ProfileImageModel.deleteOne(query);
    return deletedProfileImage;
  } catch (error) {
    console.log("Error while deleting profile image", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export const deleteAllProfileImages = async ({
  query,
}: {
  query: FilterQuery<IProfileImage>;
}) => {
  try {
    const deletedProfileImages = await ProfileImageModel.deleteMany(query);
    return deletedProfileImages;
  } catch (error) {
    console.log("Error while deleting all profile images", error);
    throw new APIError(StatusCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};
