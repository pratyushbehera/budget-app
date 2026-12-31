import { useMutation } from "@tanstack/react-query";
import { fetchGroupReport } from "../../../services/groupApi";
import { useToast } from "../../../contexts/ToastContext";
import { groupReport } from "../report";

export function useGroupExport(groupId) {
  const { addToast } = useToast();
  return useMutation({
    mutationFn: async () => {
      const [data, { saveGroupPdf }] = await Promise.all([fetchGroupReport(groupId), import("../pdf")]);
      await saveGroupPdf(groupReport(data));
    },
    onSuccess: () => addToast({ type: "success", title: "PDF ready", message: "Check your downloads." }),
    onError: err => addToast({ type: "error", title: "Couldn’t create the PDF", message: err.message }),
  });
}
