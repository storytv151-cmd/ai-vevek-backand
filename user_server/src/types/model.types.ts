import { Types } from "mongoose";

export interface IUser {
  _id?: Types.ObjectId;
  past_id?: string;
  firstName: string;
  lastName: string;
  userRole: string;
  credit: number;
  memorableLimit: number;
  messageLimit: number;
  imageLimit: number;
  videoCredits?: number;
  email: string;
  password: string;
  profileImage: Types.ObjectId;
  deviceId: string;
  deviceType: string;
  firebaseUserId: string;
  isGuestLogin: boolean;
  isGoogleLogin: boolean;
  isAppleLogin: boolean;
  isSubscribe: boolean;
  isFeedback: boolean;
  isModelTrackingActive: boolean;
  planType: string;
  expireTime: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IImage {
  _id?: Types.ObjectId;
  user?: Types.ObjectId;
  description?: string;
  title?: string;
  url: string;
  userText: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IProfileImage {
  _id?: Types.ObjectId;
  user: Types.ObjectId;
  url?: string;
  bgImage?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IFeedback {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  comment: string;
  location?: string;
  ipAddress?: string;
  feedbackGiven?: boolean;
  star?: number;
  feedback?: string;
  emoji?: string;
  option1?: string;
  option2?: string;
  option3?: string;
  option4?: string;
  buildNumber?: string;
  deviceId?: string;
  deviceVersion?: string;
  appVersion?: string;
  deviceName?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IFCMToken {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  fcmToken: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Isubscription {
  _id?: Types.ObjectId;
  trial?: number;
  receiptId?: string;
  userId?: Types.ObjectId;
  data?: string;
  deviceId?: string;
  appType?: string;
  price?: string;
  store?: string;
  purchase?: string;
  expiredTime?: string;
  subscriptionType?: string;
  originalTransactionId?: string;
  detail?: object;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IRequestForFeature {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  description: string;
  createdAt?: Date;
  updatedAt?: Date;
}
