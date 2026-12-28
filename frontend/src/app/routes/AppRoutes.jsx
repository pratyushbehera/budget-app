import { useAuth } from "../../contexts/AuthContext";
import { LoadingPage } from "../../shared/components/LoadingPage";
import { StatusPage } from "../../shared/components/StatusPage";
import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useSelector } from "react-redux";

import ProtectedLayout from "../layouts/ProtectedLayout";
const CookBookPage = lazy(() => import("@pages/CookBookPage"));

// Lazy pages
const HomePage = lazy(() => import("@pages/HomePage"));
const DashboardPage = lazy(() => import("@pages/DashboardPage"));
const ProfilePage = lazy(() => import("@pages/ProfilePage"));
const TransactionPage = lazy(() => import("@pages/TransactionPage"));
const CategoryPage = lazy(() => import("@pages/CategoryPage"));
const PlanPage = lazy(() => import("@pages/PlanPage"));
const GroupPage = lazy(() => import("@pages/GroupPage"));
const GroupsPage = lazy(() => import("@pages/GroupsPage"));
const ResetPasswordPage = lazy(() => import("@pages/ResetPasswordPage"));
const VerifyEmailPage = lazy(() => import("@pages/VerifyEmailPage"));
const ChatPage = lazy(() => import("@pages/ChatPage"));
const NotFoundPage = lazy(() => import("@pages/NotFoundPage"));

// Protected Route component
function ProtectedRoute({ children }) {
  const { isAuthenticated, error, refreshUser, logout } = useAuth();
  if (!localStorage.getItem("auth-token")) return <Navigate to="/" replace />;
  if (isAuthenticated) return children;
  if (!error) return <LoadingPage page="your account" />;
  return <StatusPage title="Couldn’t load your account" message="Check your connection and try again.">
    <button className="primary" onClick={refreshUser}>Try again</button>
    <button className="secondary" onClick={logout}>Sign out</button>
  </StatusPage>;
}

// Public Route component (redirect to dashboard if already authenticated)
function PublicRoute({ children }) {
  const token = localStorage.getItem("auth-token");
  return !token ? children : <Navigate to="/dashboard" replace />;
}

function VerificationRoute({ children }) {
  const { isAuthenticated, requiresVerification } = useSelector(
    (state) => state.auth,
  );

  // If fully authenticated & verified → dashboard
  if (isAuthenticated && !requiresVerification) {
    return <Navigate to="/dashboard" replace />;
  }

  // Otherwise allow access
  return children;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<LoadingPage />}>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<PublicRoute><HomePage /></PublicRoute>} />

        <Route
          path="/reset-password/:token"
          element={
            <PublicRoute>
              <ResetPasswordPage />
            </PublicRoute>
          }
        />

        <Route
          path="/verify-email"
          element={
            <VerificationRoute>
              <VerifyEmailPage />
            </VerificationRoute>
          }
        />

        <Route
          path="/cookbook"
          element={
            <PublicRoute>
              <CookBookPage />
            </PublicRoute>
          }
        />

        {/* Protected routes */}
        <Route
          element={
            <ProtectedRoute>
              <ProtectedLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/plan" element={<PlanPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/transactions" element={<TransactionPage />} />
          <Route path="/categories" element={<CategoryPage />} />
          <Route path="/groups" element={<GroupsPage />} />
          <Route path="/groups/:groupId" element={<GroupPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/ai-chat" element={<Navigate to="/chat" replace />} />
        </Route>

        {/* Fallback route */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
