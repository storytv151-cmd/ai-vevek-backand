import axios from "axios";
import { StatusCodes } from "http-status-codes";
import { generateJWT } from "../../utility/genJWT";
import { Request, Response } from "express";
import { createUser, findUser, updateUser } from "../../services/user.service";
import { uploadMediaToS3 } from "../../services/image.service";
import { deleteFCMToken, saveFCMToken } from "../../services/fcm.service";
import { getAuth } from "firebase-admin/auth";
import { Request as AuthRequest } from "../../types/request.types";
import { genNumericId } from "../../utility/genUniqueChar";
import { UserModel } from "../../models/user.model";
import { createProfileImage } from "../../services/profileImage.service";
import { redisClient } from "../../utility/startServer";

export const mobileAuthGoogleController = async (
  req: Request,
  res: Response
) => {
  const payload = req.body;
  const auth_token = req.headers["google-id-token"] as string;
  try {
    // const firebaseUser = await getAuth().verifyIdToken(auth_token)

    let user = await findUser({ query: { firebaseUserId: payload.firebaseUserId } });

    if (!user) {
      user = await findUser({ query: { email: payload.email } });
    }

    if (!user) {
      let image = payload.profileImage;
      delete payload.profileImage;
      user = await createUser(
        new UserModel({
          ...payload,
          deviceId: "",
          email: payload.email,
          firebaseUserId: payload.firebaseUserId,
          isGoogleLogin: true,
        })
      );

      payload.profileImage = image;
      let notificationObj = {
        fcmToken: payload.FCMToken,
        title: "Welcome to Aivana AI 💙",
        body: "Enjoy free chat messages, image generations, and smart assistant features to get started.",
        type: "google Sign-up notification",
      };

      let event = "notification-sender-server";
      await redisClient.publish(event, JSON.stringify(notificationObj));

      // await sendNotification(notificationObj);
    } else {
      await updateUser({
        query: { _id: user._id.toString() },
        update: {
          deviceId: "",
          deviceType: payload.deviceType ?? "",
          isGoogleLogin: true,
        },
      });
    }

    if (payload.profileImage) {
      const response = await axios.get(payload.profileImage, {
        responseType: "arraybuffer",
      });
      const profileImage = await uploadMediaToS3(
        "profileImage",
        response.data,
        "image/png",
        "google_login_image.png"
      );
      const img = await createProfileImage({
        user: user._id,
        url: profileImage.url,
      });
      await updateUser({
        query: { _id: user._id.toString() },
        update: { profileImage: img._id },
      });
    }

    if (payload.FCMToken) {
      await saveFCMToken(user._id.toString(), payload.FCMToken);
    }

    const token = generateJWT({ id: user._id.toString() });
    const u = await findUser({
      query: { _id: user._id.toString() },
      populate: [{ path: "profileImage" }],
    });

    let key = `user:${user._id.toString()}`;
    await redisClient.set(key, JSON.stringify(u));
    await redisClient.expire(key, 1800); // 30 minutes

    console.log("user===>>", u, "\n token===>>", token);

    res.header("x-auth-token", token);

    res.status(StatusCodes.OK).json({
      message: "User logged in successfully",
      success: true,
      data: u,
    });
  } catch (error) {
    console.log("error", "error in login with google", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Something happened wrong try again after sometime.",
    });
  }
};

export const mobileAuthAppleController = async (
  req: Request,
  res: Response
) => {
  const payload = req.body;
  const auth_token = req.headers["apple-id-token"] as string;
  try {
    const firebaseUser = await getAuth().verifyIdToken(auth_token);

    // console.log(payload, "payload");

    let user = await findUser({ query: { firebaseUserId: firebaseUser.uid } });

    if (!user) {
      user = await findUser({ query: { email: firebaseUser.email } });
    }

    // genearte random string
    const random_name = `${genNumericId()}`;

    if (!user) {
      let image = payload.profileImage;
      delete payload.profileImage;

      user = await createUser(
        new UserModel({
          email: firebaseUser.email,
          firebaseUserId: firebaseUser.uid,
          firstName: firebaseUser?.firstName,
          lastName: random_name,
          // deviceId: payload?.deviceId ?? "",
          deviceType: payload?.deviceType ?? "",
          isAppleLogin: true,
        })
      );

      payload.profileImage = image;
      // if (firebaseUser.picture) {
      //   const response = await axios.get(firebaseUser.picture, {
      //     responseType: "arraybuffer",
      //   });
      //   const profileImage = await uploadMediaToS3(
      //     "profileImage",
      //     response.data,
      //     "image/png",
      //     "google_login_image.png"
      //   );
      //   const img = await createProfileImage({
      //     user: user._id,
      //     url: profileImage.url,
      //   });
      //   await updateUser({
      //     query: { _id: user._id.toString() },
      //     update: { profileImage: img._id },
      //   });
      // }

      let notificationObj = {
        fcmToken: payload.FCMToken,
        title: "Welcome to Aivana AI 💙",
        body: "Enjoy free chat messages, image generations, and smart assistant features to get started.",
        type: "apple Sign-up notification",
      };

      let event = "notification-sender-server";
      await redisClient.publish(event, JSON.stringify(notificationObj));

      // await sendNotification(notificationObj);
    } else {
      await updateUser({
        query: { _id: user._id.toString() },
        update: {
          // deviceId: payload.deviceId ?? "",
          deviceType: payload.deviceType ?? "",
          isAppleLogin: true,
        },
      });
    }

    if (payload.profileImage) {
      const response = await axios.get(firebaseUser.picture, {
        responseType: "arraybuffer",
      });
      const profileImage = await uploadMediaToS3(
        "profileImage",
        response.data,
        "image/png",
        "google_login_image.png"
      );
      const img = await createProfileImage({
        user: user._id,
        url: profileImage.url,
      });
      await updateUser({
        query: { _id: user._id.toString() },
        update: { profileImage: img._id },
      });
    }

    if (payload.FCMToken) {
      await saveFCMToken(user._id.toString(), payload.FCMToken);
    }

    const token = generateJWT({ id: user._id.toString() });

    console.log("token", token);

    const u = await findUser({
      query: { _id: user._id.toString() },
      populate: [{ path: "profileImage" }],
    });

    let key = `user:${user._id.toString()}`;
    await redisClient.set(key, JSON.stringify(u));
    await redisClient.expire(key, 1800); // 30 minutes

    res.header("x-auth-token", token);

    res.status(StatusCodes.OK).json({
      message: "User logged in successfully",
      success: true,
      data: u,
    });
  } catch (error) {
    console.log("error in login with google", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Something happened wrong try again after sometime.",
    });
  }
};

export const mobileLogoutController = async (
  req: AuthRequest,
  res: Response
) => {
  const user = req.authUser._id.toString();

  await deleteFCMToken(user);

  res.status(StatusCodes.OK).json({
    message: "User logged out successfully",
    success: true,
  });
};

export const guestLoginController = async (req: Request, res: Response) => {
  try {
    const payloadValue = req.body;

    let user = await findUser({ query: { deviceId: payloadValue.deviceId } });

    if (!user) {
      payloadValue.lastName =
        Math.floor(Math.random() * (99999 - 10000 + 1)) + 10000;

      user = await createUser(
        new UserModel({
          ...payloadValue,
          isGuestLogin: true,
        })
      );
    } else {
      if (payloadValue.FCMToken) {
        await saveFCMToken(user._id.toString(), payloadValue.FCMToken);
      }
    }
    const populateUser = await findUser({ query: { _id: user._id } });

    const token = generateJWT({ id: user._id.toString() });
    user = null;
    console.log("user===>>", populateUser, "\n token===>>", token);

    let key = `user:${populateUser._id.toString()}`;
    await redisClient.set(key, JSON.stringify(populateUser));
    await redisClient.expire(key, 1800); // 30 minutes

    res.header("x-auth-token", token);

    res.status(StatusCodes.OK).json({
      message: "User logged in successfully",
      success: true,
      data: populateUser,
    });
    return;
  } catch (error) {
    console.log("error in login with guest", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Something happened wrong try again after sometime.",
    });
  }
};
