import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./apiClient";

export function useStatement() {
  const cache = useQueryClient();
  return useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: body => api.post("/api/v1/imports", body),
    onSettled: (_, error, body) => {
      if (body.confirm) {
        for (const key of ["transactions", "accounts", "dashboard"]) cache.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}
