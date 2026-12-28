import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { useResetPassword } from "../services/authApi";
import { useToast } from "../contexts/ToastContext";
import { AuthDone } from "../features/auth/components/AuthDone";
import { AuthLayout } from "../features/auth/layouts/AuthLayout";
import Button from "@/shared/system/Button";
import Input from "@/shared/system/FormField/Input";

const resetPasswordSchema = yup.object().shape({
  password: yup
    .string()
    .required("Password is required")
    .min(6, "Password must be at least 6 characters"),
  confirmPassword: yup
    .string()
    .oneOf([yup.ref("password"), null], "Passwords do not match")
    .required("Please confirm your password"),
});

export default function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(resetPasswordSchema),
  });

  const resetPasswordMutation = useResetPassword();

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => navigate("/"), 2500);
    return () => clearTimeout(timer);
  }, [success, navigate]);

  const onSubmit = async (data) => {
    try {
      await resetPasswordMutation.mutateAsync({
        token,
        password: data.password,
      });

      setSuccess(true);

      addToast({
        type: "success",
        title: "Password Updated",
        message: "Your password has been reset successfully.",
      });
    } catch (err) {
      if (err.status === 429) {
        addToast({
          type: "warning",
          title: "Please wait",
          message: "You’ve requested too many password resets.",
        });
        return;
      }
      addToast({
        type: "error",
        title: "Reset Failed",
        message:
          err.message ||
          "The reset link is invalid or has expired. Please request a new one.",
      });
    }
  };

  return (
    <AuthLayout
      title={success ? "You’re all set" : "Create a new password"}
      subtitle={success ? "Your new password is ready to use." : "Use at least 6 characters."}
    >
      {!success ? (
        <form onSubmit={handleSubmit(onSubmit)}>
          <div>
            <Input
              label="New password"
              id="password"
              type="password"
              autoComplete="new-password"
              required
              placeholder="••••••••"
              error={errors?.password?.message}
              {...register("password")}
            />

            <Input
              label="Confirm new password"
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              placeholder="••••••••"
              error={errors?.confirmPassword?.message}
              {...register("confirmPassword")}
            />
          </div>

          <Button type="submit" isLoading={resetPasswordMutation.isPending}>
            {resetPasswordMutation.isPending
              ? "Updating..."
              : "Update password"}
          </Button>
        </form>
      ) : (
        <AuthDone title="Password updated">
          <p>Taking you to sign in…</p>
        </AuthDone>
      )}
    </AuthLayout>
  );
}
