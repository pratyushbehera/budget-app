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

// A group on hold has no balances. The report then lists the expenses to fix instead.
export const fetchGroupReport = async (groupId) => {
  const [group, transactions, totals] = await Promise.all([
    api.get(`/api/groups/${groupId}`),
    api.get(`/api/groups/${groupId}/transactions`),
    api.get(`/api/groups/${groupId}/summary`).then(summary => ({ summary }), error => {
      if (error.data?.review?.length) return { review: error.data.review };
      throw error;
    }),
  ]);
  return { group, transactions, ...totals };
};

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

export const useJoinLink = (groupId) =>
  useQuery({
    queryKey: ["group-join-link", groupId],
    queryFn: () => api.get(`/api/groups/${groupId}/join-link`),
    staleTime: 0,
  });

// true makes a new link and ends the old one. false turns it off.
export const useChangeJoinLink = (groupId) => {
  const qc = useQueryClient();
  const path = `/api/groups/${groupId}/join-link`;

  return useMutation({
    mutationFn: (on) => on ? api.post(path) : api.del(path),
    onSuccess: (data) => qc.setQueryData(["group-join-link", groupId], data),
  });
};

export const useGroupByLink = (token) =>
  useQuery({
    queryKey: ["group-by-link", token],
    queryFn: () => api.get(`/api/groups/join/${encodeURIComponent(token)}`),
    retry: false,
    staleTime: 0,
  });

export const useJoinGroup = (token) => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: () => api.post(`/api/groups/join/${encodeURIComponent(token)}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["groups"] }),
  });
};

const useEmailSetting = (key, path) =>
  useQuery({ queryKey: key, queryFn: () => api.get(path), staleTime: 0, retry: false });

const useEmailSwitch = (key, path) => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (on) => api.put(path, { on }),
    onSuccess: (data) => qc.setQueryData(key, data),
  });
};

const ofGroup = (groupId) => [["group-email", groupId], `/api/groups/${groupId}/email`];
const ofLink = (token) => [["group-email-link", token], `/api/groups/email-link/${encodeURIComponent(token)}`];

export const useGroupEmail = (groupId) => useEmailSetting(...ofGroup(groupId));
export const useSwitchGroupEmail = (groupId) => useEmailSwitch(...ofGroup(groupId));
export const useEmailLink = (token) => useEmailSetting(...ofLink(token));
export const useSwitchEmailLink = (token) => useEmailSwitch(...ofLink(token));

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
