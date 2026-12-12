import express from "express";
import {
  mobileAuthAppleController,
  mobileAuthGoogleController,
  mobileLogoutController,
  guestLoginController,
  emailSignupController,
  emailLoginController,
} from "../controllers/user/auth.controller";
import { validateJWT } from "../middlewares/validateJWT";
import { validateReqSchema } from "../middlewares/validateReqSchema";
import {
  validate_google_login,
  validate_apple_login,
  validate_guest_login,
  validate_email_signup,
  validate_email_login,
} from "../validators/validate.auth";
const auth_router = express.Router();

// mobile routes
auth_router.post(
  "/google",
  validateReqSchema(validate_google_login),
  mobileAuthGoogleController
);
auth_router.post(
  "/apple",
  validateReqSchema(validate_apple_login),
  mobileAuthAppleController
);
auth_router.post(
  "/guest",
  validateReqSchema(validate_guest_login),
  guestLoginController
);
auth_router.post(
  "/email/signup",
  validateReqSchema(validate_email_signup),
  emailSignupController
);
auth_router.post(
  "/email/login",
  validateReqSchema(validate_email_login),
  emailLoginController
);
auth_router.post("/logout", validateJWT, mobileLogoutController);

export { auth_router };
