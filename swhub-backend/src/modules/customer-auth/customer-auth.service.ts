import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import { prisma } from "../../config/database";
import { sendOtpEmail, sendPasswordResetOtpEmail } from "../../config/brevo";
import { env } from "../../config/env";

function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function generateOtpExpiry() {
  return new Date(Date.now() + 10 * 60 * 1000);
}

function generateToken(customer: {
  id: number;
  email: string;
}) {
  return jwt.sign(
    {
      id: customer.id,
      email: customer.email,
      role: "CUSTOMER",
    },
    env.JWT_SECRET,
    {
      expiresIn: "7d",
    }
  );
}

export class CustomerAuthService {

  // =========================
  // REGISTER
  // =========================

  static async register(data: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) {

    const email = data.email.toLowerCase().trim();

    const existingEmail =
      await prisma.customer.findUnique({
        where: {
          email,
        },
      });

    if (existingEmail) {

      if (!existingEmail.isVerified) {

        const otp = generateOtp();
        const otpExpiresAt = generateOtpExpiry();

        await prisma.customer.update({
          where: {
            id: existingEmail.id,
          },
          data: {
            otpCode: otp,
            otpExpiresAt,
          },
        });

        await sendOtpEmail(
          existingEmail.email,
          existingEmail.name,
          otp
        );

        return {
          requiresVerification: true,
          customerId: existingEmail.id,
          email: existingEmail.email,
          message: "Verification OTP sent",
        };
      }

      throw new Error("Email already registered");
    }

    const existingPhone =
      await prisma.customer.findUnique({
        where: {
          phone: data.phone,
        },
      });

    if (existingPhone) {
      throw new Error(
        "Phone number already registered"
      );
    }

    const hashedPassword =
      await bcrypt.hash(data.password, 10);

    const otp = generateOtp();
    const otpExpiresAt = generateOtpExpiry();

    const customer =
      await prisma.customer.create({
        data: {
          name: data.name,
          email,
          phone: data.phone,
          password: hashedPassword,

          isVerified: false,

          otpCode: otp,
          otpExpiresAt,
        },
      });

    await sendOtpEmail(
      customer.email,
      customer.name,
      otp
    );

    return {
      requiresVerification: true,
      customerId: customer.id,
      email: customer.email,
      message: "Verification OTP sent",
    };
  }

  // =========================
  // VERIFY OTP
  // =========================

  static async verifyOtp(
    identifier: { customerId?: number; email?: string },
    otp: string
  ) {
    const trimmedOtp = (otp || "").trim();

    const normalizedEmail = identifier.email
      ? identifier.email.toLowerCase().trim()
      : undefined;

    let customer = null;

    if (identifier.customerId && !isNaN(Number(identifier.customerId))) {
      customer = await prisma.customer.findUnique({
        where: { id: Number(identifier.customerId) },
      });
    } else if (normalizedEmail) {
      customer = await prisma.customer.findUnique({
        where: { email: normalizedEmail },
      });
    }

    if (!customer && normalizedEmail) {
      customer = await prisma.customer.findUnique({
        where: { email: normalizedEmail },
      });
    }

    if (!customer) {
      throw new Error("Customer not found");
    }

    if (customer.isVerified) {
      throw new Error("Account is already verified");
    }

    if (!customer.otpCode) {
      throw new Error("No OTP found. Please request a new OTP");
    }

    if (!customer.otpExpiresAt || customer.otpExpiresAt < new Date()) {
      throw new Error("OTP has expired. Please request a new OTP");
    }

    if (customer.otpCode !== trimmedOtp) {
      throw new Error("Invalid OTP");
    }

    const updatedCustomer = await prisma.customer.update({
      where: {
        id: customer.id,
      },
      data: {
        isVerified: true,
        otpCode: null,
        otpExpiresAt: null,
      },
    });

    const token = generateToken({
      id: updatedCustomer.id,
      email: updatedCustomer.email,
    });

    return {
      customer: {
        id: updatedCustomer.id,
        name: updatedCustomer.name,
        email: updatedCustomer.email,
        phone: updatedCustomer.phone,
        isBlocked: updatedCustomer.isBlocked,
        isVerified: updatedCustomer.isVerified,
      },
      token,
    };
  }

  // =========================
  // RESEND OTP
  // =========================

  static async resendOtp(
    identifier: { customerId?: number; email?: string }
  ) {
    const normalizedEmail = identifier.email
      ? identifier.email.toLowerCase().trim()
      : undefined;

    let customer = null;

    if (identifier.customerId && !isNaN(Number(identifier.customerId))) {
      customer = await prisma.customer.findUnique({
        where: { id: Number(identifier.customerId) },
      });
    } else if (normalizedEmail) {
      customer = await prisma.customer.findUnique({
        where: { email: normalizedEmail },
      });
    }

    if (!customer && normalizedEmail) {
      customer = await prisma.customer.findUnique({
        where: { email: normalizedEmail },
      });
    }

    if (!customer) {
      throw new Error("Customer not found");
    }

    if (customer.isVerified) {
      throw new Error("Account is already verified");
    }

    const otp = generateOtp();
    const otpExpiresAt = generateOtpExpiry();

    await prisma.customer.update({
      where: {
        id: customer.id,
      },
      data: {
        otpCode: otp,
        otpExpiresAt,
      },
    });

    await sendOtpEmail(
      customer.email,
      customer.name,
      otp
    );

    return {
      customerId: customer.id,
      email: customer.email,
      message: "New OTP sent",
    };
  }

  // =========================
  // LOGIN
  // =========================

  static async login(
    email: string,
    password: string
  ) {
    const normalizedEmail = (email || "").toLowerCase().trim();

    const customer = await prisma.customer.findUnique({
      where: {
        email: normalizedEmail,
      },
    });

    if (!customer) {
      const error: any = new Error("No account found for this email. Please create an account to continue.");
      error.code = "ACCOUNT_NOT_FOUND";
      throw error;
    }

    if (customer.isBlocked) {
      const error: any = new Error("Your account has been blocked");
      error.code = "ACCOUNT_BLOCKED";
      throw error;
    }

    if (!customer.isVerified) {
      const error: any = new Error("Please verify your email before logging in");
      error.code = "UNVERIFIED_ACCOUNT";
      error.customerId = customer.id;
      error.email = customer.email;
      throw error;
    }

    const passwordMatch = await bcrypt.compare(
      password,
      customer.password
    );

    if (!passwordMatch) {
      const error: any = new Error("Invalid email or password");
      error.code = "INVALID_CREDENTIALS";
      throw error;
    }

    const token = generateToken({
      id: customer.id,
      email: customer.email,
    });

    return {
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        isBlocked: customer.isBlocked,
        isVerified: customer.isVerified,
      },
      token,
    };
  }

  // ============================================
  // GOOGLE LOGIN / REGISTER (google-auth-library)
  // ============================================

  static async googleLogin(idToken: string) {
    if (!idToken || typeof idToken !== "string" || !idToken.trim()) {
      throw new Error("Google ID token is required");
    }

    const cleanClientId = (env.GOOGLE_CLIENT_ID || "").replace(/[\r\n\s]+/g, "").trim();
    if (!cleanClientId) {
      throw new Error(
        "Google authentication is not yet configured on the server. GOOGLE_CLIENT_ID is missing."
      );
    }

    const client = new OAuth2Client(cleanClientId);

    let ticket;
    try {
      const allowedAudiences = Array.from(
        new Set([cleanClientId, (env.GOOGLE_CLIENT_ID || "").trim()].filter(Boolean))
      );

      ticket = await client.verifyIdToken({
        idToken: idToken.trim(),
        audience: allowedAudiences,
      });
    } catch (err: any) {
      console.error("Google verifyIdToken error:", err?.message || err);
      throw new Error(`Google token verification failed: ${err?.message || "Invalid or expired token"}`);
    }

    const payload = ticket.getPayload();
    if (!payload) {
      throw new Error("Invalid Google token payload");
    }

    // 1. Verify issuer
    const validIssuers = ["accounts.google.com", "https://accounts.google.com"];
    if (!payload.iss || !validIssuers.includes(payload.iss)) {
      throw new Error("Invalid token issuer");
    }

    // 2. Verify email is verified by Google
    if (!payload.email || !payload.email_verified) {
      throw new Error("Google account email is not verified");
    }

    // 3. Google immutable subject (sub)
    const googleSub = payload.sub;
    if (!googleSub) {
      throw new Error("Google token is missing subject (sub) claim");
    }

    const email = payload.email.toLowerCase().trim();
    const name = payload.name?.trim() || email.split("@")[0] || "Google User";

    // 4. Safe account mapping by Google's stable sub identifier
    let customer = await prisma.customer.findUnique({
      where: { googleId: googleSub },
    });

    if (customer) {
      // Handle blocked account
      if (customer.isBlocked) {
        const error: any = new Error("Your account has been blocked. Please contact support.");
        error.code = "ACCOUNT_BLOCKED";
        throw error;
      }
    } else {
      // Check if account already exists with this email
      const existingByEmail = await prisma.customer.findUnique({
        where: { email },
      });

      if (existingByEmail) {
        // SECURITY: Do not silently link an existing password account solely because its email matches!
        const error: any = new Error(
          "An account with this email already exists. Please log in using your password."
        );
        error.code = "ACCOUNT_EXISTS_WITH_PASSWORD";
        throw error;
      }

      // Create new customer tied strictly to googleId
      const randomPassword = crypto.randomUUID() + "-" + Date.now();
      const hashedPassword = await bcrypt.hash(randomPassword, 10);
      const placeholderPhone = `g_${googleSub.slice(-8)}_${Math.floor(1000 + Math.random() * 9000)}`;

      try {
        customer = await prisma.customer.create({
          data: {
            googleId: googleSub,
            name,
            email,
            phone: placeholderPhone,
            password: hashedPassword,
            isVerified: true,
            isBlocked: false,
          },
        });
      } catch (err: any) {
        // Handle concurrent account creation
        if (err.code === "P2002") {
          customer = await prisma.customer.findUnique({
            where: { googleId: googleSub },
          });
          if (!customer) {
            throw new Error("Account creation conflict occurred. Please try again.");
          }
        } else {
          throw err;
        }
      }
    }

    // 5. Generate standard customer session JWT
    const token = generateToken({
      id: customer.id,
      email: customer.email,
    });

    return {
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        isBlocked: customer.isBlocked,
        isVerified: customer.isVerified,
      },
      token,
    };
  }

  // =========================
  // PROFILE
  // =========================

  static async getProfile(id: number) {

    const customer =
      await prisma.customer.findUnique({
        where: {
          id,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isBlocked: true,
          isVerified: true,
          createdAt: true,
        },
      });

    if (!customer) {
      throw new Error(
        "Customer not found"
      );
    }

    return customer;
  }

  // =========================
  // FORGOT PASSWORD — SEND OTP
  // =========================

  static async forgotPassword(email: string) {
    const normalizedEmail = (email || "").toLowerCase().trim();

    const customer = await prisma.customer.findUnique({
      where: {
        email: normalizedEmail,
      },
    });

    if (!customer) {
      const error: any = new Error("No account found for this email address.");
      error.code = "ACCOUNT_NOT_FOUND";
      throw error;
    }

    if (customer.isBlocked) {
      const error: any = new Error("Your account has been blocked. Please contact support.");
      error.code = "ACCOUNT_BLOCKED";
      throw error;
    }

    const otp = generateOtp();
    const otpExpiresAt = generateOtpExpiry();

    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        otpCode: otp,
        otpExpiresAt,
      },
    });

    await sendPasswordResetOtpEmail(
      customer.email,
      customer.name,
      otp
    );

    return {
      email: customer.email,
      message: "Password reset OTP sent to your email",
    };
  }

  // =========================
  // FORGOT PASSWORD — VERIFY OTP
  // =========================

  static async verifyResetOtp(email: string, otp: string) {
    const normalizedEmail = (email || "").toLowerCase().trim();
    const trimmedOtp = (otp || "").trim();

    const customer = await prisma.customer.findUnique({
      where: {
        email: normalizedEmail,
      },
    });

    if (!customer) {
      const error: any = new Error("No account found for this email address.");
      error.code = "ACCOUNT_NOT_FOUND";
      throw error;
    }

    if (customer.isBlocked) {
      const error: any = new Error("Your account has been blocked. Please contact support.");
      error.code = "ACCOUNT_BLOCKED";
      throw error;
    }

    if (!customer.otpCode) {
      throw new Error("No OTP found. Please request a new OTP");
    }

    if (!customer.otpExpiresAt || customer.otpExpiresAt < new Date()) {
      throw new Error("OTP has expired. Please request a new OTP");
    }

    if (customer.otpCode !== trimmedOtp) {
      throw new Error("Invalid OTP");
    }

    // Consume OTP immediately and verify email if it wasn't verified yet
    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        otpCode: null,
        otpExpiresAt: null,
        ...(customer.isVerified ? {} : { isVerified: true }),
      },
    });

    const resetToken = jwt.sign(
      {
        id: customer.id,
        email: customer.email,
        purpose: "PASSWORD_RESET",
      },
      env.JWT_SECRET,
      {
        expiresIn: "15m",
      }
    );

    return {
      email: customer.email,
      resetToken,
    };
  }

  // =========================
  // FORGOT PASSWORD — RESET PASSWORD
  // =========================

  static async resetPassword(resetToken: string, newPassword: string) {
    let decoded: any;
    try {
      decoded = jwt.verify(resetToken, env.JWT_SECRET);
    } catch {
      throw new Error("Your verification session has expired. Please verify your email again.");
    }

    if (!decoded || decoded.purpose !== "PASSWORD_RESET" || !decoded.id) {
      throw new Error("Invalid password reset session. Please verify your email again.");
    }

    const customer = await prisma.customer.findUnique({
      where: { id: Number(decoded.id) },
    });

    if (!customer) {
      throw new Error("Account not found");
    }

    if (customer.isBlocked) {
      const error: any = new Error("Your account has been blocked. Please contact support.");
      error.code = "ACCOUNT_BLOCKED";
      throw error;
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        password: hashedPassword,
        otpCode: null,
        otpExpiresAt: null,
      },
    });

    return {
      message: "Password reset successful. You can now sign in with your new password.",
    };
  }
}
