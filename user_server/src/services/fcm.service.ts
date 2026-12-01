import { FCMTokenModel } from "../models/fcm.model";

export const saveFCMToken = async (userId: string, fcmToken: string) => {
  let token = {};
  try {
    const FCMTokenExists = await isFCMTokenExists(userId);
    if (FCMTokenExists) {
      token = await updateFCMToken(userId, fcmToken);
    } else {
      token = await createFCMToken(userId, fcmToken);
    }
    return token;
  } catch (error) {
    console.log("Error in saveFCMToken service: ", error);
    throw new Error("Error in saveFCMToken service");
  }
};

const updateFCMToken = async (userId: string, fcmToken: string) => {
  try {
    const FCMToken = await FCMTokenModel.findOneAndUpdate(
      { userId },
      { fcmToken },
      { new: true }
    );
    return FCMToken;
  } catch (error) {
    console.log("Error in updateFCMToken service: ", error);
    throw new Error("Error in updateFCMToken service");
  }
};

export const isFCMTokenExists = async (userId: string) => {
  try {
    const FCMToken = await getFCMToken(userId);
    return Boolean(FCMToken?.fcmToken);
  } catch (error) {
    console.log("Error in isFCMTokenExists service: ", error);
    throw new Error("Error in isFCMTokenExists service");
  }
};

export const deleteFCMToken = async (userId: string) => {
  try {
    await FCMTokenModel.findOneAndDelete({ userId });
  } catch (error) {
    console.log("Error in deleteFCMToken service: ", error);
    throw new Error("Error in deleteFCMToken service");
  }
};

export const getFCMToken = async (userId: string) => {
  try {
    const FCMToken = await FCMTokenModel.findOne({ userId }).lean();
    return FCMToken;
  } catch (error) {
    console.log("Error in getFCMTokens service: ", error);
    throw new Error("Error in getFCMTokens service");
  }
};

export const getAllUsersFCMToken = async () => {
  try {
    const FCMToken = await FCMTokenModel.find().distinct("fcmToken").lean();
    return FCMToken;
  } catch (error) {
    console.log("Error in getFCMTokens service: ", error);
    throw new Error("Error in getFCMTokens service");
  }
};

export const createFCMToken = async (userId: string, fcmToken: string) => {
  try {
    const f = await FCMTokenModel.create({ userId, fcmToken });
    return f.toObject();
  } catch (error) {
    console.log("Error in createFCMToken service: ", error);
    throw new Error("Error in createFCMToken service ");
  }
};
