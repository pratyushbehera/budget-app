import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./apiClient";

/* -----------------------------------------------------
   AUTH API CALLS
----------------------------------------------------- */

// POST /auth/login
const loginUser = (credentials) => api.post("/api/auth/login", credentials); // no token needed

// POST /auth/signup
const registerUser = (userData) => api.post("/api/auth/signup", userData);

// GET /auth/me
const getCurrentUser = async () => {
  const user = await api.get("/api/auth/me");
  if (!user?._id) throw new Error("Could not verify this session.");
  return user;
};

// PUT /auth/profile
const updateUserProfile = (userData) => api.put("/api/auth/profile", userData);

// POST /auth/forgot-password
const forgotPassword = (email) =>
  api.post("/api/auth/forgot-password", { email });

const resetPassword = async ({ token, password }) =>
  api.post("/api/auth/reset-password", { token, password });

// POST /auth/verify-email
const verifyEmail = (payload) => api.post("/api/auth/verify-email", payload);

// POST /auth/resend-email-otp
const resendEmailOtp = (email) =>
  api.post("/api/auth/resend-email-otp", { email });
/* -----------------------------------------------------
   AUTH HOOKS
----------------------------------------------------- */

// LOGIN
export const useLogin = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: loginUser,
    onSuccess: (data) => {
      if (data.token) {
        localStorage.setItem("auth-token", data.token);
      }

      // refresh user data
      qc.invalidateQueries({ queryKey: ["currentUser"] });
    },
  });
};

// REGISTER
export const useRegister = () => {
  return useMutation({
    mutationFn: registerUser,
  });
};

// CURRENT USER
export const useCurrentUser = () => {
  return useQuery({
    queryKey: ["currentUser"],
    queryFn: getCurrentUser,
    enabled: !!localStorage.getItem("auth-token"),
    staleTime: 60000,
    refetchOnWindowFocus: true,
    networkMode: "always",
    retry: (count, err) => err.status !== 401 && navigator.onLine && count < 1,
  });
};

// UPDATE PROFILE
export const useUpdateProfile = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: updateUserProfile,
    onSuccess: (data) => {
      if (data.token) {
        localStorage.setItem("auth-token", data.token);
      }
      qc.invalidateQueries({ queryKey: ["currentUser"] });
      // A password change revokes every developer key.
      qc.invalidateQueries({ queryKey: ["developerKeys"] });
    },
  });
};

// Turns the weekly spending email on or off. Stays pending until the profile shows the saved value.
export const useSwitchWeeklyEmail = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (weeklyEmail) => updateUserProfile({ weeklyEmail }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["currentUser"] }),
  });
};

// FORGOT PASSWORD
export const useForgotPassword = () => {
  return useMutation({
    mutationFn: forgotPassword,
  });
};

// LOGOUT
export const useLogout = () => {
  const qc = useQueryClient();

  return useCallback(() => {
    localStorage.removeItem("auth-token");
    qc.clear();
  }, [qc]);
};

export const useResetPassword = () => {
  return useMutation({
    mutationFn: resetPassword,
  });
};

export const useVerifyEmail = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: verifyEmail,
    onSuccess: (data) => {
      if (data.token) {
        localStorage.setItem("auth-token", data.token);
      }
      qc.invalidateQueries({ queryKey: ["currentUser"] });
    },
  });
};

export const useResendEmailOtp = () => {
  return useMutation({
    mutationFn: resendEmailOtp,
  });
};

const developerKeys = ["developerKeys"];

export const useDeveloperKeys = (enabled) =>
  useQuery({
    queryKey: developerKeys,
    queryFn: () => api.get("/api/auth/dev-key"),
    enabled,
  });

export const useGenerateDeveloperKey = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post("/api/auth/dev-key"),
    onSuccess: () => qc.invalidateQueries({ queryKey: developerKeys }),
  });
};

export const useRevokeDeveloperKey = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/auth/dev-key/${id}`),
    onSettled: () => qc.invalidateQueries({ queryKey: developerKeys }),
  });
};
