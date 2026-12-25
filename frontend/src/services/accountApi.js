import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { api } from "./apiClient";

export function useAccounts() {
  const userId = useSelector(s => s.auth.user?._id);
  return useQuery({
    queryKey: ["accounts", userId],
    enabled: !!userId,
    queryFn: () => api.get("/api/v1/accounts"),
    select: data => data.accounts || [],
  });
}

export function useCreateAccount() {
  const cache = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: body => api.post("/api/v1/accounts", body),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["accounts"] }),
  });
}
