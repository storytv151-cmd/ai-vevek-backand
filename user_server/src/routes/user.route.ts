import express from "express";
import { validateJWT } from "../middlewares/validateJWT";
import {
  deleteAccountController,
  getUserDetailsController,
  updateUserDetailsController,
  updateUserProfileImageController,
  getUserFCMtokenController,
  requestForFeaturesController,
  getUserSubscriptionDetailsController,
} from "../controllers/user/user.controller";
import { filesUpload } from "../middlewares/fileUpload";
import { validateReqSchema } from "../middlewares/validateReqSchema";
import { validate_get_country_of_user } from "../validators/validate.user";

const user_router = express.Router();

user_router.get("/", validateJWT, getUserDetailsController);
user_router.get(
  "/subscription",
  validateJWT,
  getUserSubscriptionDetailsController
);

user_router.patch(
  "/profile",
  validateJWT,
  filesUpload,
  updateUserProfileImageController
);
user_router.patch(
  "/update-user-details",
  validateJWT,
  updateUserDetailsController
);
user_router.delete("/delete-account", validateJWT, deleteAccountController);
user_router.get("/fcm-token/:userId", getUserFCMtokenController);
user_router.post(
  "/request-for-feature",
  validateJWT,
  requestForFeaturesController
);

export { user_router };
