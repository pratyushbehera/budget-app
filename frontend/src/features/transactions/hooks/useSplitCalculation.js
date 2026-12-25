import { useState } from "react";
import { calculateSplit } from "./splitMath.mjs";

export function useSplitCalculation(amount, groupMembers = [], original) {
  const [mode, setMode] = useState(null);
  const [inputs, setInputs] = useState({});
  const members = groupMembers.filter(m => m.userId?._id && m.status !== "pending")
    .map(m => {
      const userId = m.userId._id;
      const prior = original?.splitDetails?.find(s =>
        s.userId ? s.userId === userId : s.email === m.email);
      return {
        userId, email: m.email, amount: prior?.shareAmount ?? 0, percent: 0,
        ...inputs[userId],
      };
    });
  const equal = calculateSplit(original?.groupAmount ?? original?.amount, "equal", members);
  const custom = original?.groupId && members.some((m, i) =>
    equal.splitDetails[i].amount !== (original.splitDetails.find(s => s.userId === m.userId)?.shareAmount ?? 0));
  const splitMode = mode || (custom ? "exact" : "equal");
  const update = (index, field, value) => {
    const id = members[index].userId;
    setInputs(prev => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  };
  return {
    ...calculateSplit(amount, splitMode, members),
    splitMode,
    setSplitMode: setMode,
    updatePercent: (i, value) => update(i, "percent", value),
    updateExact: (i, value) => update(i, "amount", value),
  };
}
