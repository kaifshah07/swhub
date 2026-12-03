import { Router } from "express";

import {
  CustomerAuthController,
} from "./customer-auth.controller";

import validateRequest from "../../middleware/validateRequest";

import {
  registerCustomerSchema,
  loginCustomerSchema,
  verifyOtpSchema,
  resendOtpSchema,
  googleAuthSchema,
  forgotPasswordSchema,
  verifyResetOtpSchema,
  resetPasswordSchema,
} from "./customer-auth.validation";

import {
  authenticateCustomer,
} from "./customer-auth.middleware";

const router = Router();


// REGISTER

router.post(
  "/register",
  validateRequest(registerCustomerSchema),
  CustomerAuthController.register
);


// VERIFY OTP

router.post(
  "/verify-otp",
  validateRequest(verifyOtpSchema),
  CustomerAuthController.verifyOtp
);


// RESEND OTP

router.post(
  "/resend-otp",
  validateRequest(resendOtpSchema),
  CustomerAuthController.resendOtp
);


// LOGIN

router.post(
  "/login",
  validateRequest(loginCustomerSchema),
  CustomerAuthController.login
);


// GOOGLE AUTH

router.post(
  "/google",
  validateRequest(googleAuthSchema),
  CustomerAuthController.google
);


// FORGOT PASSWORD — SEND OTP

router.post(
  "/forgot-password",
  validateRequest(forgotPasswordSchema),
  CustomerAuthController.forgotPassword
);


// FORGOT PASSWORD — VERIFY OTP

router.post(
  "/verify-reset-otp",
  validateRequest(verifyResetOtpSchema),
  CustomerAuthController.verifyResetOtp
);


// FORGOT PASSWORD — RESET PASSWORD

router.post(
  "/reset-password",
  validateRequest(resetPasswordSchema),
  CustomerAuthController.resetPassword
);


// CURRENT CUSTOMER

router.get(
  "/me",
  authenticateCustomer,
  CustomerAuthController.me
);


export default router;