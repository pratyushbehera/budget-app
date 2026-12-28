import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { claimDevice } from "../../../services/pushApi";

// Keeps the open app in step with notifications that arrive on, or are tapped on, this device.
export function useDeviceMessages() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    claimDevice().catch(() => {}); // Offline or signed out. The next launch tries again.
  }, []);
  useEffect(() => {
    const worker = navigator.serviceWorker;
    const receive = ({ data }) => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      if (data?.type === "open") navigate(data.path);
    };
    worker?.addEventListener("message", receive);
    return () => worker?.removeEventListener("message", receive);
  }, [navigate, queryClient]);
}
