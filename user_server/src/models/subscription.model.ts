import { Schema, model, Types, Document } from "mongoose";
import { Isubscription } from "../types/model.types";

const subscription = new Schema<Isubscription>(
  {
    receiptId: { type: String, default: "" },
    userId: { type: Schema.Types.ObjectId, ref: "users", default: null },
    data: { type: String, default: "" },
    trial: {
      type: Number,
      default: 0,
    },
    deviceId: {
      type: String,
      default: "",
    },
    appType: {
      type: String,
      default: "",
    },
    price: {
      type: String,
      default: "",
    },
    store: {
      type: String,
      default: "",
    },
    purchase: {
      type: String,
      default: "",
    },
    detail: {
      type: Object,
      default: null,
    },
    expiredTime: {
      type: String,
      default: "",
    },
    subscriptionType: {
      type: String,
      default: "",
    },
    originalTransactionId: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

export const subscriptionModel = model<Isubscription>(
  "subscription",
  subscription
);
