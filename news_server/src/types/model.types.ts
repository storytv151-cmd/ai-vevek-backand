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

export interface INews {
  _id?: string;
  author?: string;
  title: string;
  description?: string;
  content: string;
  url: string;
  image?: string;
  source?: string;
  sourceUrl?: string;
  category?: string;
  language?: string;
  country?: string;
  published_at?: string;
  impressions?: number;
  clicks?: number;
  chatWithAI?: number;
  isSaved?: boolean;
  isDislike?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ISavedNews {
  _id?: Types.ObjectId;
  user: Types.ObjectId;
  newsId: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ISavedNewsFilterSetting {
  _id?: Types.ObjectId;
  user: Types.ObjectId;
  saved: string[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IDislike {
  _id?: Types.ObjectId;
  user?: Types.ObjectId;
  newsId?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}
