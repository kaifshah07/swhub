"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  KeyRound,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import {
  forgotPasswordCustomer,
  verifyResetOtpCustomer,
  resetPasswordCustomer,
} from "../admin/services/api/customerAuth";
import toast from "react-hot-toast";

type Step = "email" | "otp" | "password" | "done";

function extractErrorMessage(err: any, fallback: string) {
  return (
    err?.response?.data?.errors?.[0]?.message ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") || "";

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(emailParam);
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (emailParam && !email) {
      setEmail(emailParam);
    }
  }, [emailParam, email]);

  useEffect(() => {
    if (step !== "otp" || countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, countdown]);

  async function handleSendOtp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    const normalizedEmail = email.toLowerCase().trim();
    if (!normalizedEmail) {
      setError("Please enter your registered email address.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const result = await forgotPasswordCustomer(normalizedEmail);
      if (!result.success) {
        throw new Error(result.message || "Failed to send verification OTP.");
      }

      setEmail(result.data?.email || normalizedEmail);
      setOtp("");
      setCountdown(60);
      setStep("otp");
      toast.success("Verification OTP sent to your email!");
    } catch (err: any) {
      const code = err?.response?.data?.code;
      const status = err?.response?.status;
      if (code === "ACCOUNT_NOT_FOUND" || status === 404) {
        setError("No account found for this email. Please create an account to continue.");
      } else if (code === "ACCOUNT_BLOCKED" || status === 403) {
        setError("Your account has been blocked. Please contact customer support.");
      } else if (!err?.response) {
        setError("Unable to connect to the server. Please check your internet connection and try again.");
      } else {
        setError(extractErrorMessage(err, "Unable to send OTP. Please try again."));
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    if (otp.length !== 6) {
      setError("Please enter the complete 6-digit verification code.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const result = await verifyResetOtpCustomer(email, otp);
      if (!result.success || !result.data?.resetToken) {
        throw new Error(result.message || "OTP verification failed.");
      }

      setResetToken(result.data.resetToken);
      setStep("password");
      toast.success("Email verified! Please set your new password.");
    } catch (err: any) {
      const backendMsg = extractErrorMessage(err, "");
      if (backendMsg.toLowerCase().includes("expired")) {
        setError("This verification code has expired. Please request a new code below.");
      } else if (backendMsg.toLowerCase().includes("invalid")) {
        setError("Invalid verification code. Please check your email and try again.");
      } else if (!err?.response) {
        setError("Network error. Please check your connection and try again.");
      } else {
        setError(backendMsg || "OTP verification failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (resending || countdown > 0) return;

    try {
      setResending(true);
      setError("");

      const result = await forgotPasswordCustomer(email);
      if (!result.success) {
        throw new Error(result.message || "Failed to resend code.");
      }

      setCountdown(60);
      toast.success("A fresh verification code has been sent to your email!");
    } catch (err: any) {
      setError(
        extractErrorMessage(
          err,
          "Unable to resend OTP right now. Please try again in a moment."
        )
      );
    } finally {
      setResending(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const result = await resetPasswordCustomer(resetToken, newPassword);
      if (!result.success) {
        throw new Error(result.message || "Failed to update password.");
      }

      setStep("done");
      toast.success("Password updated successfully! You can now sign in.");
    } catch (err: any) {
      const msg = extractErrorMessage(err, "Unable to reset password. Please try again.");
      if (msg.toLowerCase().includes("expired")) {
        setError(msg);
      } else if (!err?.response) {
        setError("Network error. Please check your connection and try again.");
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  const currentStepNumber =
    step === "email" ? 1 : step === "otp" ? 2 : 3;

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        {/* BRAND BADGE */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-blue-50 text-primary mb-3 shadow-sm border border-primary/20">
            {step === "done" ? <CheckCircle2 size={28} /> : <KeyRound size={28} />}
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">
            {step === "email" && "Forgot Password"}
            {step === "otp" && "Verify Your Email"}
            {step === "password" && "Create New Password"}
            {step === "done" && "Password Updated"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {step === "email" &&
              "Enter your registered email address to receive a 6-digit verification code."}
            {step === "otp" && (
              <>
                We sent a 6-digit verification code to{" "}
                <strong className="text-slate-800">{email}</strong>
              </>
            )}
            {step === "password" &&
              "Your email is verified. Enter a strong new password for your account."}
            {step === "done" &&
              "Your password has been changed successfully. Sign in to continue shopping."}
          </p>
        </div>

        {/* CARD */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-8 shadow-xl shadow-slate-900/5">
          {/* STEP PROGRESS INDICATOR */}
          {step !== "done" && (
            <div className="mb-6 flex items-center justify-between gap-2 text-[11px] font-bold">
              <div
                className={`flex-1 rounded-full py-1.5 text-center transition ${
                  currentStepNumber >= 1
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-400"
                }`}
              >
                1. Email
              </div>
              <div
                className={`flex-1 rounded-full py-1.5 text-center transition ${
                  currentStepNumber >= 2
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-400"
                }`}
              >
                2. OTP
              </div>
              <div
                className={`flex-1 rounded-full py-1.5 text-center transition ${
                  currentStepNumber >= 3
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-400"
                }`}
              >
                3. Password
              </div>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-2xl bg-red-600/10 p-3.5 text-xs font-semibold text-red-600 border border-red-200">
              <p>{error}</p>
              {error.includes("create an account") && (
                <Link
                  href="/register"
                  className="mt-1.5 inline-block font-bold text-primary underline"
                >
                  Create an Account Now →
                </Link>
              )}
            </div>
          )}

          {/* STEP 1: EMAIL INPUT */}
          {step === "email" && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail
                    size={16}
                    className="absolute left-3.5 top-3.5 text-slate-400"
                  />
                  <input
                    type="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    required
                    autoFocus
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-3 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white shadow-md shadow-slate-900/10 transition hover:bg-slate-800 active:scale-95 disabled:opacity-60"
              >
                {loading ? (
                  "Sending Verification Code..."
                ) : (
                  <>
                    <span>Send Verification OTP</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          )}

          {/* STEP 2: OTP VERIFICATION */}
          {step === "otp" && (
            <div>
              <form onSubmit={handleVerifyOtp} className="space-y-6">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2 text-center">
                    Enter 6-Digit Verification Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    required
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="000000"
                    className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50/50 py-3.5 text-center text-3xl font-black tracking-[0.5em] outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/20 text-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white shadow-md shadow-slate-900/10 transition hover:bg-slate-800 active:scale-95 disabled:opacity-50"
                >
                  {loading ? (
                    "Verifying..."
                  ) : (
                    <>
                      <span>Verify Email & Continue</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 text-center text-xs text-slate-500">
                <span>Didn&apos;t receive the code? </span>
                {countdown > 0 ? (
                  <span className="font-bold text-slate-400">
                    Resend in {countdown}s
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resending}
                    className="inline-flex items-center gap-1 font-bold text-primary hover:underline disabled:opacity-50"
                  >
                    <RotateCcw size={12} />
                    {resending ? "Sending..." : "Resend OTP Now"}
                  </button>
                )}
              </div>

              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setError("");
                    setOtp("");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-600 hover:underline"
                >
                  <ArrowLeft size={12} />
                  Change email address
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: NEW PASSWORD */}
          {step === "password" && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200/80 px-3.5 py-2.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 size={15} className="shrink-0" />
                <span className="truncate">Verified: {email}</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  New Password (min 6 characters)
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="absolute left-3.5 top-3.5 text-slate-400"
                  />
                  <input
                    type={showNewPassword ? "text" : "password"}
                    name="newPassword"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    minLength={6}
                    required
                    autoFocus
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-10 py-3 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="absolute left-3.5 top-3.5 text-slate-400"
                  />
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    name="confirmPassword"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    minLength={6}
                    required
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-10 py-3 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white shadow-md shadow-slate-900/10 transition hover:bg-slate-800 active:scale-95 disabled:opacity-60"
              >
                {loading ? (
                  "Updating Password..."
                ) : (
                  <>
                    <span>Reset Password</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          )}

          {/* STEP 4: SUCCESS */}
          {step === "done" && (
            <div className="text-center space-y-5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200">
                <CheckCircle2 size={28} />
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Your password for <strong className="text-slate-900">{email}</strong> has been
                updated. You can now sign in with your new password.
              </p>
              <Link
                href="/login"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white shadow-md shadow-slate-900/10 transition hover:bg-slate-800 active:scale-95"
              >
                <span>Go to Sign In</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          )}

          {/* FOOTER */}
          {step !== "done" && (
            <>
              <div className="mt-6 flex items-center justify-center gap-2 text-[11px] font-semibold text-slate-400">
                <ShieldCheck size={14} className="text-primary" />
                <span>Secure Email OTP Verification</span>
              </div>

              <p className="mt-5 text-center text-xs font-medium text-slate-500">
                Remembered your password?{" "}
                <Link
                  href="/login"
                  className="font-bold text-primary hover:underline"
                >
                  Back to Sign In
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm font-medium text-slate-500">
          Loading...
        </div>
      }
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}
