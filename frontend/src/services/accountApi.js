import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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

const base = "/api/v1/accounts";

export function useAccountAction() {
  const cache = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ path = "", body, method = "put" }) => api[method](base + path, body),
    onSuccess: () => Promise.all(["accounts", "transfers"].map(key =>
      cache.invalidateQueries({ queryKey: [key] }),
    )),
  });
}

export function useTransfers() {
  const userId = useSelector(s => s.auth.user?._id);
  return useInfiniteQuery({
    queryKey: ["transfers", userId],
    enabled: !!userId,
    initialPageParam: "",
    queryFn: ({ pageParam }) => api.get(`${base}/transfers${pageParam ? `?before=${pageParam}` : ""}`),
    getNextPageParam: ({ transfers }) => transfers.length === 50 ? transfers.at(-1)._id : undefined,
  });
}
