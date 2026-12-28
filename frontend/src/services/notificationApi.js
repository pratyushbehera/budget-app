import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./apiClient";

// Fetch notifications
export const useNotifications = () => {
  return useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get("/api/notifications"),
    //refetchInterval: 30000, // Refresh every 30 seconds
  });
};

// Mark single as read
export const useMarkRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.put(`/api/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
};

// Mark all as read
export const useMarkAllRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.put("/api/notifications/read-all"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
};

// Also take the notification off the phone or desktop if it is still showing there.
const closeOnDevice = async (filter) => {
  const registration = await navigator.serviceWorker?.getRegistration();
  const shown = await registration?.getNotifications(filter);
  shown?.forEach((notification) => notification.close());
};

// Delete one for good. It leaves the list right away and returns if the request fails.
export const useRemoveNotification = () => {
  const queryClient = useQueryClient();
  const queryKey = ["notifications"];
  return useMutation({
    mutationFn: (id) => api.del(`/api/notifications/${id}`),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (list) => list?.filter((item) => item._id !== id));
    },
    onSuccess: (_, id) => {
      closeOnDevice({ tag: id }).catch(() => {});
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
};

// Delete everything up to the newest one on screen
export const useClearNotifications = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (until) => api.del(`/api/notifications?until=${encodeURIComponent(until)}`),
    onSuccess: () => {
      closeOnDevice().catch(() => {});
      return queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
};
