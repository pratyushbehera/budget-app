import { useAuth } from "../../contexts/AuthContext";
import { LoadingPage } from "../../shared/components/LoadingPage";
import { StatusPage } from "../../shared/components/StatusPage";
import { savePendingJoin, signedInPath } from "../../shared/utils/pendingJoin";
import { Suspense, lazy, useState } from "react";
import { Routes, Route, Navigate, useParams } from "react-router-dom";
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
const GoalsPage = lazy(() => import("@pages/GoalsPage"));
const GroupPage = lazy(() => import("@pages/GroupPage"));
const GroupsPage = lazy(() => import("@pages/GroupsPage"));
const JoinGroupPage = lazy(() => import("@pages/JoinGroupPage"));
const UnsubscribePage = lazy(() => import("@pages/UnsubscribePage"));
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

// Keeps the group link before a signed-out person is sent to sign in.
function JoinRoute() {
  const { token } = useParams();
  useState(() => savePendingJoin(token));
  return <ProtectedRoute><ProtectedLayout /></ProtectedRoute>;
}

// Public Route component (redirect to dashboard if already authenticated)
function PublicRoute({ children }) {
  const token = localStorage.getItem("auth-token");
  return !token ? children : <Navigate to={signedInPath()} replace />;
}

function VerificationRoute({ children }) {
  const { isAuthenticated, requiresVerification } = useSelector(
    (state) => state.auth,
  );

  // If fully authenticated & verified → dashboard
  if (isAuthenticated && !requiresVerification) {
    return <Navigate to={signedInPath()} replace />;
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

        {/* Works signed in or out */}
        <Route path="/unsubscribe/:token" element={<UnsubscribePage />} />

        <Route element={<JoinRoute />}>
          <Route path="/join/:token" element={<JoinGroupPage />} />
        </Route>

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
          <Route path="/goals" element={<GoalsPage />} />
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
