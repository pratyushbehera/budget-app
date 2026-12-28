import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useCurrentUser, useLogout } from "../services/authApi";
import { useDispatch, useSelector } from "react-redux";
import { setUser, logout as logoutAction } from "../features/auth/authSlice";

import { AuthContext } from "./AuthContext";

export function AuthProvider({ children }) {
  const dispatch = useDispatch();
  const [expired, setExpired] = useState(false);
  const navigate = useNavigate();
  const { user, isAuthenticated } = useSelector((state) => state.auth);

  const { data: currentUser, isLoading, error, refetch } = useCurrentUser();

  const logoutMutation = useLogout();

  // Sync TanStack Query data with Redux
  useEffect(() => {
    if (currentUser && localStorage.getItem("auth-token")) {
      setExpired(false);
      dispatch(setUser(currentUser));
    }
  }, [currentUser, dispatch]);

  useEffect(() => {
    const expire = () => {
      setExpired(true);
      logoutMutation();
      dispatch(logoutAction());
      navigate("/", { replace: true });
    };
    const sync = event => {
      if (event.key === "auth-token" || event.key === null) window.location.reload();
    };
    const restore = event => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("finpal:expired", expire);
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("finpal:expired", expire);
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", restore);
    };
  }, [dispatch, logoutMutation, navigate]);

  const login = async () => {
    // This will now be handled by the useLogin hook in components
    // We keep this function for context API consistency
  };

  const logout = () => {
    logoutMutation();
    dispatch(logoutAction());
  };

  const refreshUser = () => {
    refetch();
  };

  const value = {
    expired,
    user,
    isAuthenticated,
    loading: isLoading,
    error: error?.message,
    login,
    logout,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
