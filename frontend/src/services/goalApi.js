import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { api } from "./apiClient";

const base = "/api/v1/goals";

export function useGoals() {
  const userId = useSelector(s => s.auth.user?._id);
  return useQuery({
    queryKey: ["goals", userId],
    enabled: !!userId,
    // A transfer reversed elsewhere changes progress.
    staleTime: 0,
    queryFn: () => api.get(base),
    select: data => data.goals || [],
  });
}

export function useContributions(goalId) {
  const userId = useSelector(s => s.auth.user?._id);
  return useQuery({
    queryKey: ["goal-contributions", userId, goalId],
    enabled: !!userId,
    staleTime: 0,
    queryFn: () => api.get(`${base}/${goalId}/contributions`),
    select: data => data.contributions || [],
  });
}

/** Method is post, put or del. A contribution can move money, so account data is refreshed too. */
export function useGoalAction() {
  const cache = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ method, path = "", body }) => api[method](base + path, body),
    onSuccess: () => Promise.all(["goals", "goal-contributions", "accounts", "transfers"].map(key =>
      cache.invalidateQueries({ queryKey: [key] }),
    )),
  });
}
