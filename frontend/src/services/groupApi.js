import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./apiClient";
import { confirmRepayment } from "./accountApi";

/* -----------------------------------------------------
   GROUP FETCHING
----------------------------------------------------- */

export const useGroups = (userId) =>
  useQuery({
    queryKey: ["groups", userId],
    queryFn: () => api.get("/api/groups"),
    staleTime: 5 * 60 * 1000,
    enabled: !!localStorage.getItem("auth-token") && !!userId,
  });

export const useGroup = (groupId) =>
  useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.get(`/api/groups/${groupId}`),
    enabled: !!groupId,
  });

export const useGroupTransactions = (groupId) =>
  useQuery({
    queryKey: ["group", groupId, "transactions"],
    queryFn: () => api.get(`/api/groups/${groupId}/transactions`),
    enabled: !!groupId,
  });

export const useGroupSummary = (groupId) =>
  useQuery({
    queryKey: ["group", groupId, "summary"],
    queryFn: () => api.get(`/api/groups/${groupId}/summary`),
    enabled: !!groupId,
  });

export const useSharedBalances = (userId) =>
  useQuery({
    queryKey: ["group-balances", userId],
    queryFn: () => api.get("/api/groups/balances"),
    enabled: !!userId,
    // Any group expense can change these, so check again on every visit.
    staleTime: 0,
  });

export const useGroupActivity = (groupId) =>
  useQuery({
    queryKey: ["group-activity", groupId],
    queryFn: () => api.get(`/api/groups/${groupId}/activity`),
    enabled: !!groupId,
    refetchInterval: 1000 * 60 * 60,
  });

/* -----------------------------------------------------
   CREATE & UPDATE
----------------------------------------------------- */

export const useCreateGroup = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (group) => api.post("/api/groups", group),
    onSuccess: () => qc.invalidateQueries(["groups"]),
  });
};

export const useUpdateGroup = (groupId) => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ group }) => api.put(`/api/groups/${groupId}`, group),
    onSuccess: () => qc.invalidateQueries(["group", groupId]),
  });
};

/* -----------------------------------------------------
   SETTLEMENT
----------------------------------------------------- */

const refreshSettlements = (qc) => Promise.all(
  ["group", "group-balances", "group-activity", "repayments", "accounts"].map(key => qc.invalidateQueries({ queryKey: [key] })),
);

export const useSettleUp = (groupId) => {
  const qc = useQueryClient();

  return useMutation({
    // The debt and the payer's own account are separate records. Both calls are safe to repeat.
    mutationFn: async ({ settlement, accountId }) => {
      const tx = await api.post(`/api/groups/${groupId}/settle`, settlement);
      if (!accountId) return {};
      return confirmRepayment({ id: tx._id, accountId }).then(() => ({}), accountError => ({ accountError }));
    },

    onSuccess: () => refreshSettlements(qc),
  });
};

export const useSettleAll = (memberId) => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ settlement, accountId }) => {
      const { transactionId } = await api.post(`/api/groups/balances/${memberId}/settle`, settlement);
      if (!accountId) return {};
      return confirmRepayment({ id: transactionId, accountId }).then(() => ({}), accountError => ({ accountError }));
    },

    // Also after an error: a balance that changed meanwhile is the usual reason.
    onSettled: () => refreshSettlements(qc),
  });
};

export const useReverseSettlement = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, id }) =>
      api.put(`/api/groups/${groupId}/settlements/${encodeURIComponent(id)}/reverse`),

    onSuccess: () => refreshSettlements(qc),
  });
};

/* -----------------------------------------------------
   MEMBERSHIP MANAGEMENT
----------------------------------------------------- */

export const useRemoveMember = (groupId) => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (member) => api.post(`/api/groups/${groupId}/remove`, member),

    onSuccess: () => qc.invalidateQueries(["group", groupId]),
  });
};

export const useLeaveGroup = (groupId) => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: () => api.post(`/api/groups/${groupId}/leave`),
    onSuccess: () => qc.invalidateQueries(["groups"]),
  });
};

export const useInviteMember = (groupId) => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (member) => api.post(`/api/groups/${groupId}/invite`, member),

    onSuccess: () => qc.invalidateQueries(["group", groupId]),
  });
};

export const useAcceptInvite = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, reject }) =>
      api.post("/api/groups/invites/accept", { groupId, reject }),

    onSuccess: () => qc.invalidateQueries(["groups"]),
  });
};

/* -----------------------------------------------------
   DELETE GROUP
----------------------------------------------------- */

export const useDeleteGroup = (groupId) => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: () => api.del(`/api/groups/${groupId}`),

    onSuccess: () => {
      qc.invalidateQueries(["groups"]);
    },
  });
};
