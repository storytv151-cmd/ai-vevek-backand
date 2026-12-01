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
  planType: string;
  expireTime: string;
  createdAt?: Date;
  updatedAt?: Date;
}
export interface IMemorable {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  content: string;
  utcTime: string;
  expiryTime?: string;
  category?: string;
  type: {
    recurringType: "one-time" | "recurring";
    value: "daily" | "weekly" | "monthly" | "yearly";
  };
  status?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ITodoList {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  description: string[];
  status: "pending" | "completed";
  // type?: "personal" | "work" | "other";
  // runningType?: "one-time" | "recurring";
  // expireTime?: string;
  sequence?: number;
  createdAt?: Date;
  updatedAt?: Date;
}
