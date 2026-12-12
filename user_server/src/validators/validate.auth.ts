import Joi from "joi";
import { Joi_ObjectId } from "./custom";

export const validate_guest_login = {
  body: Joi.object()
    .keys({
      firstName: Joi.string().optional(),
      lastName: Joi.string().optional(),
      deviceId: Joi.string().optional(),
      deviceType: Joi.string().optional(),
      FCMToken: Joi.string().optional(),
    })
    .required(),
};

export const validate_google_login = {
  body: Joi.object()
    .keys({
      firstName: Joi.string().required(),
      lastName: Joi.string().required(),
      email: Joi.string().email().required(),
      firebaseUserId: Joi.string().required(),
      FCMToken: Joi.string().optional(),
      deviceId: Joi.string().optional(),
      deviceType: Joi.string().optional(),
      profileImage: Joi.string().optional(),
    })
    .required(),
};

export const validate_email_signup = {
  body: Joi.object()
    .keys({
      firstName: Joi.string().trim().required(),
      lastName: Joi.string().trim().optional().allow(""),
      email: Joi.string().trim().lowercase().email().required(),
      password: Joi.string().min(8).max(128).required(),
      deviceType: Joi.string().optional().allow(""),
      FCMToken: Joi.string().optional().allow(""),
    })
    .required(),
};

export const validate_email_login = {
  body: Joi.object()
    .keys({
      email: Joi.string().trim().lowercase().email().required(),
      password: Joi.string().required(),
      deviceType: Joi.string().optional().allow(""),
      FCMToken: Joi.string().optional().allow(""),
    })
    .required(),
};

export const validate_apple_login = {
  body: Joi.object()
    .keys({
      firstName: Joi.string().optional().allow(""),
      lastName: Joi.string().optional().allow(""),
      email: Joi.string().email().required().allow(""),
      firebaseUserId: Joi.string().required(),
      FCMToken: Joi.string().optional(),
      deviceId: Joi.string().optional(),
      deviceType: Joi.string().optional(),
      profileImage: Joi.string().optional(),
    })
    .required(),
};
