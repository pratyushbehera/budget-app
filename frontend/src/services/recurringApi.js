import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./apiClient";

// =============================
// 🔁 GET Pending Recurring
// =============================
export const usePendingRecurring = () => {
  return useQuery({
    queryKey: ["recurring", "pending"],
    queryFn: () => api.get("/api/recurring-instances?status=pending"),

    enabled: !!localStorage.getItem("auth-token"),
    staleTime: 60 * 1000, // 1 min (these change often)
    retry: 1,
  });
};

export const useApproveRecurring = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, amount, date }) =>
      api.post(`/api/recurring-instances/${id}/approve`, {
        amount,
        date,
      }),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recurring"] });
      qc.invalidateQueries({ queryKey: ["transactions"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["accounts"] });
    },
  });
};

export const useSkipRecurring = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id) => api.post(`/api/recurring-instances/${id}/skip`),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
};

export const useRecurringRules = () => {
  return useQuery({
    queryKey: ["recurring", "rules"],
    queryFn: () => api.get("/api/recurring-rules"),
    enabled: !!localStorage.getItem("auth-token"),
    staleTime: 5 * 60 * 1000,
  });
};

export const useCreateRecurringRules = () => {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: rules => api.post("/api/recurring-rules", rules),

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
};

export const useStopRecurringRule = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id) => api.post(`/api/recurring-rules/${id}/stop`),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
};

// 🔁 Enable inactive recurring rule
export const useEnableRecurringRule = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id) => api.post(`/api/recurring-rules/${id}/enable`),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
};

// ❌ Delete inactive recurring rule
export const useDeleteRecurringRule = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id) => api.del(`/api/recurring-rules/${id}`),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
};

export function useBills(month, userId) {
  return useQuery({
    queryKey: ["recurring", "bills", userId, month],
    queryFn: () => api.get(`/api/v1/bills?month=${month}`),
    enabled: !!userId,
    staleTime: 60000,
    retry: 1,
  });
}

export function useClassifyBill() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ ruleId, subscription }) => api.put(`/api/v1/bills/${ruleId}`, { subscription }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["recurring"] }),
  });
}

export function useRecordBill() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ ruleId, dueDate, amount, date }) =>
      api.post(`/api/v1/bills/${ruleId}/record`, { dueDate, amount, date }),
    // A refusal usually means the bill was settled elsewhere, so reload in both cases.
    onSettled: () => Promise.all(["recurring", "transactions", "dashboard", "accounts"]
      .map(key => cache.invalidateQueries({ queryKey: [key] }))),
  });
}
