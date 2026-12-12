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
import { isReviewerEmail, REVIEWER_PREMIUM } from "../../utility/reviewer";
import {
  emailQuery,
  hashPassword,
  normalizeEmail,
  verifyPassword,
} from "../../utility/password";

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

    // Play/App Store reviewer bypass
    if (isReviewerEmail(user.email)) {
      await updateUser({
        query: { _id: user._id.toString() },
        update: { ...REVIEWER_PREMIUM },
      });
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

    // Play/App Store reviewer bypass
    if (isReviewerEmail(user.email)) {
      await updateUser({
        query: { _id: user._id.toString() },
        update: { ...REVIEWER_PREMIUM },
      });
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

// ---------------- Email + password login ----------------

// Shared success path, same as Google login: reviewer premium, JWT header,
// reload user (without password), cache in Redis, same response shape.
const sendEmailAuthSuccess = async (res: Response, userId: string) => {
  const user = await findUser({ query: { _id: userId } });

  // Play/App Store reviewer bypass
  if (isReviewerEmail(user?.email)) {
    await updateUser({ query: { _id: userId }, update: { ...REVIEWER_PREMIUM } });
  }

  const token = generateJWT({ id: userId });
  const u: any = await findUser({
    query: { _id: userId },
    populate: [{ path: "profileImage" }],
  });
  if (u) delete u.password;

  let key = `user:${userId}`;
  await redisClient.set(key, JSON.stringify(u));
  await redisClient.expire(key, 1800); // 30 minutes

  res.header("x-auth-token", token);
  return res.status(StatusCodes.OK).json({
    message: "User logged in successfully",
    success: true,
    data: u,
  });
};

export const emailSignupController = async (req: Request, res: Response) => {
  const { firstName, lastName, password, deviceType, FCMToken } = req.body;
  const email = normalizeEmail(req.body.email);
  try {
    // Any existing account (Google, Apple, guest or email) with this email -> 409.
    // Never attach a password to an existing Google/Apple account.
    const existing = await findUser({ query: emailQuery(email) });
    if (existing) {
      return res.status(StatusCodes.CONFLICT).json({
        success: false,
        message: "An account with this email already exists. Please sign in.",
      });
    }

    const user = await createUser(
      new UserModel({
        firstName,
        lastName: lastName ?? "",
        email,
        password: await hashPassword(password),
        deviceId: "",
        deviceType: deviceType ?? "",
        isGoogleLogin: false,
        isAppleLogin: false,
        isGuestLogin: false,
      })
    );

    if (FCMToken) {
      await saveFCMToken(user._id.toString(), FCMToken);
      await redisClient.publish(
        "notification-sender-server",
        JSON.stringify({
          fcmToken: FCMToken,
          title: "Welcome to Aivana AI 💙",
          body: "Enjoy free chat messages, image generations, and smart assistant features to get started.",
          type: "email Sign-up notification",
        })
      );
    }

    return await sendEmailAuthSuccess(res, user._id.toString());
  } catch (error) {
    console.log("error in email signup", error?.message);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: "Something happened wrong try again after sometime.",
    });
  }
};

export const emailLoginController = async (req: Request, res: Response) => {
  const { password, deviceType, FCMToken } = req.body;
  const email = normalizeEmail(req.body.email);
  try {
    const user: any = await UserModel.findOne(emailQuery(email))
      .select("+password")
      .lean();

    // 400 (not 401): the app treats 401 as "session expired".
    if (!user || !(await verifyPassword(password, user.password))) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const id = user._id.toString();
    if (deviceType !== undefined) {
      await updateUser({ query: { _id: id }, update: { deviceType } });
    }
    if (FCMToken) {
      await saveFCMToken(id, FCMToken);
    }

    return await sendEmailAuthSuccess(res, id);
  } catch (error) {
    console.log("error in email login", error?.message);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: "Something happened wrong try again after sometime.",
    });
  }
};
