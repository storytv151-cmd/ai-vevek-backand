import { Response } from "express";
import { Request } from "../../types/request.types";
import { StatusCodes } from "http-status-codes";
import { findUser, updateUser } from "../../services/user.service";
import { uploadMediaToS3 } from "../../services/image.service";
import { saveProfileImageToDB } from "../../services/profileImage.service";
import { redisClient } from "../../utility/startServer";
import { UserModel } from "../../models/user.model";
import { DeletedUserModel } from "../../models/deletedUser.model";
import { getFCMToken } from "../../services/fcm.service";
import { createFeatureRequest } from "../../services/requestForFeature.service";
import {
  isReviewerEmail,
  needsReviewerPremium,
  REVIEWER_PREMIUM,
} from "../../utility/reviewer";

export const getUserDetailsController = async (req: Request, res: Response) => {
  try {
    const id = req.authUser._id.toString();
    let u = await findUser({
      query: { _id: id },
      populate: [{ path: "profileImage" }],
    });

    // Play/App Store reviewer bypass
    if (isReviewerEmail(u?.email) && needsReviewerPremium(u)) {
      await updateUser({ query: { _id: id }, update: { ...REVIEWER_PREMIUM } });
      u = { ...u, ...REVIEWER_PREMIUM };
    }

    console.log(u);

    let key = `user:${id}`;
    await redisClient.set(key, JSON.stringify(u));
    await redisClient.expire(key, 1800); // 30 minutes

    // let getFCM = await getFCMToken(id);

    // let notificationObj = {
    //   fcmToken: getFCM.fcmToken,
    //   title: "🎉 Sign-up Successful! 🎉",
    //   body: "Welcome to Aivana AI! 🤖 Start a fascinating chat with AI! Ask anything and see the magic unfold. Start exploring now!. Start exploring now! You got 5 Credit free...",
    //   type: "google Sign-up notification",
    // };

    // let event = "notification-sender-server";
    // await redisClient.publish(event, JSON.stringify(notificationObj));

    return res.status(StatusCodes.OK).json({
      data: u,
      message: "User details fetched successfully",
    });
  } catch (error) {
    console.error("Error fetching user details", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: error.message,
      success: false,
    });
  }
};

export const getUserSubscriptionDetailsController = async (
  req: Request,
  res: Response
) => {
  try {
    const id = req.authUser._id.toString();
    const user = req.authUser;

    const isModelTrackingActive = req.query.isTracking;
    // console.log(isSubscribe, "-=-=-=-=-=-=-=-=-=-");

    let uu = await updateUser({
      query: { _id: id },
      update: {
        isModelTrackingActive: isModelTrackingActive == "true" ? true : false,
      },
    });

    console.log(uu, "uu----------------");

    const u = await findUser({
      query: { _id: id },
      populate: [{ path: "profileImage" }],
    });

    let key = `user:${id}`;
    if (await redisClient.exists(key)) {
      await redisClient.del(key);
    }
    await redisClient.set(key, JSON.stringify(u));
    await redisClient.expire(key, 1800); // 30 minutes

    console.log(u);

    return res.status(StatusCodes.OK).json({
      data: u,
      message: "User details fetched successfully",
    });
  } catch (error) {
    console.error("Error fetching user details", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: error.message,
      success: false,
    });
  }
};

export const updateUserDetailsController = async (
  req: Request,
  res: Response
) => {
  try {
    const id = req.authUser._id.toString();

    const payload = req.body;

    if (payload?.profileImage === "") {
      delete payload?.profileImage;
    }

    const u = await updateUser({ query: { _id: id }, update: payload });

    return res.status(StatusCodes.OK).json({
      data: u,
      message: "User details updated successfully",
    });
  } catch (error) {
    console.error("Error updating user details", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: error.message,
      success: false,
    });
  }
};

export const updateUserProfileImageController = async (
  req: Request,
  res: Response
) => {
  try {
    const id = req.authUser._id;
    const files = req.body.files;

    const image = await uploadMediaToS3(
      "profileImage",
      files[0].buffer,
      files[0].mimetype,
      files[0].originalname
    );

    const u = await saveProfileImageToDB({ user: id, url: image.url });

    return res.status(StatusCodes.OK).json({
      data: u,
      message: "Profile image updated successfully",
    });
  } catch (error) {
    console.error("Error updating profile image", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: error.message,
      success: false,
    });
  }
};

export const deleteAccountController = async (req: Request, res: Response) => {
  const user = req.authUser._id.toString();
  try {
    const { _id, ...u } = await findUser({ query: { _id: user } });

    await UserModel.findByIdAndDelete(user);

    await DeletedUserModel.create([
      {
        past_id: user,
        ...u,
      },
    ]);

    const pattern = `*${user}*`;
    const keys = await redisClient.keys(pattern);

    for (const key of keys) {
      await redisClient.del(key);
    }

    let getFCM = await getFCMToken(_id.toString());

    // Users without an FCM token (e.g. email signup without FCMToken) get no goodbye
    // notification; the account is already deleted, so still return 200.
    if (getFCM?.fcmToken) {
      let notificationObj = {
        fcmToken: getFCM.fcmToken,
        title: "Aivana signing off 🤍",
        body: "We’re sad to see you go. Thank you for being part of Aivana AI. You’re always welcome back anytime.",
        type: "delete account notification",
      };

      let event = "notification-sender-server";
      await redisClient.publish(event, JSON.stringify(notificationObj));
    }

    return res.status(StatusCodes.OK).json({
      message: "Account deleted successfully",
    });
  } catch (error) {
    console.log("Error deleting account", error);

    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: error.message,
      success: false,
    });
  }
};

export const getUserFCMtokenController = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = req.params.userId;
    const fcmToken = await getFCMToken(userId);

    return res.status(StatusCodes.OK).json({
      data: fcmToken,
      message: "User FCM token fetched successfully",
    });
  } catch (error) {
    console.error("Error fetching FCM token", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: error.message,
      success: false,
    });
  }
};

export const requestForFeaturesController = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = req.authUser._id;
    const { title, description } = req.body;

    await createFeatureRequest({
      userId,
      title,
      description,
    });

    return res.status(StatusCodes.OK).json({
      message: "Thanks for your feature request!",
    });
  } catch (error) {
    console.error("Error handling feature requests", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: error.message,
      success: false,
    });
  }
};
