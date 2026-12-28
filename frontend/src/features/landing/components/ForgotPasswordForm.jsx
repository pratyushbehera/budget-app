import { useState } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";

import { useForgotPassword } from "../../../services/authApi";
import { useToast } from "../../../contexts/ToastContext";

import { AuthDone } from "../../auth/components/AuthDone";
import Button from "@/shared/system/Button";
import Input from "@/shared/system/FormField/Input";

const forgotPasswordSchema = yup.object().shape({
  email: yup
    .string()
    .email("Please enter a valid email")
    .required("Email is required"),
});

export default function ForgotPasswordForm() {
  const [emailSent, setEmailSent] = useState(false);
  const [sentEmail, setSentEmail] = useState("");

  const { addToast } = useToast();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(forgotPasswordSchema),
  });

  const forgotPasswordMutation = useForgotPassword();

  const onSubmit = async (data) => {
    try {
      const result = await forgotPasswordMutation.mutateAsync(data.email);

      setEmailSent(true);
      setSentEmail(data.email);

      // Development-only reset token
      if (import.meta.env.DEV && result.resetToken) {
        addToast({
          type: "info",
          title: "Development Info",
          message: `Reset token: ${result.resetToken}`,
          autoHide: false,
        });
      }

      addToast({
        type: "success",
        title: "Email Sent",
        message:
          result.message ||
          "If an account with that email exists, a password reset link has been sent.",
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Request Failed",
        message: err.message || "Failed to send password reset email.",
      });
    }
  };

  if (!emailSent) {
    return (
      <form onSubmit={handleSubmit(onSubmit)}>
        <p>Enter your email and we&apos;ll send you a link to set a new password.</p>

        <div>
          <Input
            label="Email"
            id="email"
            type="email"
            autoComplete="email"
            placeholder="name@email.com"
            required
            error={errors?.email?.message}
            {...register("email")}
          />
        </div>

        <Button type="submit" isLoading={forgotPasswordMutation.isPending}>
          {forgotPasswordMutation.isPending ? "Sending..." : "Send reset link"}
        </Button>
      </form>
    );
  }

  return (
    <AuthDone title="Check your email">
      <p>
        If <b>{sentEmail}</b> has a FinPal account, a reset link is on its way.
        The link works for 10 minutes.
      </p>
      <button
        type="button"
        className="secondary"
        onClick={() => setEmailSent(false)}
      >
        Try another email
      </button>
    </AuthDone>
  );
}
