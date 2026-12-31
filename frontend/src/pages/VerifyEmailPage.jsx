import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { loginSuccess } from "../features/auth/authSlice";
import { useVerifyEmail, useResendEmailOtp } from "../services/authApi";
import { signedInPath } from "../shared/utils/pendingJoin";
import { useToast } from "../contexts/ToastContext";
import { AuthLayout } from "../features/auth/layouts/AuthLayout";
import Button from "@/shared/system/Button";
import Input from "@/shared/system/FormField/Input";

export default function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { addToast } = useToast();

  const knownEmail = location.state?.email || "";
  const codeRequested = Boolean(location.state?.codeRequested);
  const [email, setEmail] = useState(knownEmail);
  const [otp, setOtp] = useState("");

  const verifyMutation = useVerifyEmail();
  const resendMutation = useResendEmailOtp();

  // ✅ Guard to prevent multiple auto-sends
  const hasAutoSentRef = useRef(false);

  /**
   * Auto-send OTP once when page loads
   * (only for the address carried over from login, never one being typed.
   * Sign-up has already sent a code, and a second one would cancel it.)
   */
  useEffect(() => {
    if (!knownEmail || codeRequested || hasAutoSentRef.current) return;

    hasAutoSentRef.current = true;

    resendMutation
      .mutateAsync(knownEmail)
      .then(() => {
        addToast({
          type: "info",
          title: "OTP Sent",
          message: "We’ve sent a verification code to your email.",
        });
      })
      .catch((err) => {
        if (err.status === 429) {
          addToast({
            type: "warning",
            title: "Please wait",
            message: "OTP was sent recently. Try again shortly.",
          });
          return;
        }
        addToast({
          type: "error",
          title: "Code not sent",
          message: err.message || "Could not send the code. Try again later.",
          autoHide: false,
        });
      });
  }, [knownEmail, codeRequested, addToast, resendMutation]);

  const handleVerify = async (e) => {
    e.preventDefault();

    if (!email || !otp) {
      addToast({
        type: "error",
        title: "Missing fields",
        message: "Email and OTP are required.",
      });
      return;
    }

    try {
      const data = await verifyMutation.mutateAsync({ email, otp });

      dispatch(loginSuccess(data));

      addToast({
        type: "success",
        title: "Email Verified",
        message: "Your email has been verified successfully.",
      });

      navigate(signedInPath(), { replace: true });
    } catch (err) {
      if (err.status === 429) {
        addToast({
          type: "warning",
          title: "Too many attempts",
          message: "Please wait before trying again.",
          autoHide: false,
        });
        return;
      }

      addToast({
        type: "error",
        title: "Verification Failed",
        message: err.message || "Invalid or expired OTP.",
      });
    }
  };

  const handleResend = async () => {
    if (!email) return;

    try {
      await resendMutation.mutateAsync(email);

      addToast({
        type: "success",
        title: "OTP Sent",
        message: "A new OTP has been sent to your email.",
      });
    } catch (err) {
      if (err.status === 429) {
        addToast({
          type: "warning",
          title: "Slow down",
          message: "Too many requests. Please wait a few minutes.",
          autoHide: false,
        });
        return;
      }

      addToast({
        type: "error",
        title: "Failed",
        message: err.message || "Could not resend OTP. Try again later.",
      });
    }
  };

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Enter the 6-digit code we sent you."
    >
      <form onSubmit={handleVerify}>
        <div>
          <Input
            label="Email"
            id="email"
            type="email"
            autoComplete="email"
            placeholder="name@email.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <Input
            label="Verification code"
            id="otp"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="fp-code"
            placeholder="000000"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            title="Enter all 6 digits"
            required
            helperText="The code works for 10 minutes. If it hasn’t arrived, check your spam folder."
          />
        </div>

        <Button type="submit" isLoading={verifyMutation.isPending}>
          {verifyMutation.isPending ? "Checking..." : "Verify email"}
        </Button>

        <button
          type="button"
          className="secondary"
          onClick={handleResend}
          disabled={!email || resendMutation.isPending}
        >
          {resendMutation.isPending ? "Sending..." : "Send a new code"}
        </button>
      </form>
    </AuthLayout>
  );
}
