import { Types } from "mongoose";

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
