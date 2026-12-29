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
    onSuccess: () => Promise.all(["accounts", "transfers", "adjustments"].map(key =>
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

export function useRepayments(groupId = "") {
  const userId = useSelector(s => s.auth.user?._id);
  return useInfiniteQuery({
    queryKey: ["repayments", userId, groupId],
    enabled: !!userId,
    staleTime: 0,
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      if (groupId) params.append("groupId", groupId);
      if (pageParam) params.append("before", pageParam);
      return api.get(`${base}/repayments?${params}`);
    },
    getNextPageParam: ({ more, repayments }) => more ? repayments.at(-1)._id : undefined,
  });
}

export const confirmRepayment = ({ id, accountId }) => api.put(`${base}/repayments/${id}`, { accountId });

export function useRepaymentAccount() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: confirmRepayment,
    // Also after an error: a reversal on another device is the usual reason.
    onSettled: () => Promise.all(["repayments", "accounts"].map(key =>
      cache.invalidateQueries({ queryKey: [key] }),
    )),
  });
}

export function useAdjustments(accountId, enabled) {
  const userId = useSelector(s => s.auth.user?._id);
  return useInfiniteQuery({
    queryKey: ["adjustments", userId, accountId],
    enabled: !!userId && enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.get(`${base}/${accountId}/adjustments${pageParam ? `?before=${pageParam}` : ""}`),
    getNextPageParam: ({ adjustments }) => adjustments.at(-1)?.sequence > 1 ? adjustments.at(-1).sequence : undefined,
  });
}

export function useAccountHistory(accountId, { month, categoryId }) {
  const userId = useSelector(s => s.auth.user?._id);
  return useQuery({
    queryKey: ["account-history", userId, accountId, month, categoryId],
    enabled: !!userId,
    staleTime: 0,
    queryFn: () => {
      const params = new URLSearchParams();
      if (month) params.append("month", month);
      if (categoryId) params.append("categoryId", categoryId);
      return api.get(`${base}/${accountId}/history?${params}`);
    },
  });
}

export function useHistoryBatches(accountId, enabled) {
  const userId = useSelector(s => s.auth.user?._id);
  return useInfiniteQuery({
    queryKey: ["history-batches", userId, accountId],
    enabled: !!userId && enabled,
    initialPageParam: "",
    queryFn: ({ pageParam }) => api.get(`${base}/${accountId}/history/batches${pageParam ? `?before=${pageParam}` : ""}`),
    getNextPageParam: ({ batches }) => batches.length === 20 ? batches.at(-1)._id : undefined,
  });
}

export function useHistoryAction(accountId) {
  const cache = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ undo, body }) => undo
      ? api.put(`${base}/${accountId}/history/batches/${undo}/undo`)
      : api.post(`${base}/${accountId}/history`, body),
    onSuccess: () => Promise.all(["account-history", "history-batches", "accounts", "transactions"].map(key =>
      cache.invalidateQueries({ queryKey: [key] }),
    )),
  });
}
