import Joi from "joi";
import { Joi_ObjectId } from "./custom";

export const validate_update_user = {
  body: Joi.object()
    .keys({
      firstName: Joi.string().optional(),
      lastName: Joi.string().optional(),
      email: Joi.string().optional(),
    })
    .required(),
};

export const validate_profileImage_user = {
  body: Joi.object({
    profileImage: Joi.object({
      mimetype: Joi.string()
        .valid("image/jpeg", "image/png", "image/gif")
        .required(),
      size: Joi.number()
        .max(5 * 1024 * 1024) // 5MB limit
        .required(),
    }).required(),
  }).required(),
};

export const validate_get_user = {
  params: Joi.object()
    .keys({
      chatSessionsId: Joi.custom(Joi_ObjectId).required(),
    })
    .required(),
};

export const validate_get_country_of_user = {
  body: Joi.object({
    ip: Joi.string().required(),
  }).required(),
};
