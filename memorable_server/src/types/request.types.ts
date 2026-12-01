import { Request as ExpresesRequest } from "express";
import { IUser } from "./model.types";

export interface Request extends ExpresesRequest {
  authUser?: IUser;
  userId?: string;
  admin?: boolean;
}

export interface MulterFile {
  fieldname: string;
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface UserUsage {
  bql: number;
  aql: number;
  bqu: number;
  aqu: number;
  plan: string;
}
