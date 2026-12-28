import { useToast } from "../../../contexts/ToastContext";
import { useDeleteTransaction } from "../../../services/transactionApi";
import { ConfirmSheet } from "../../../shared/components/ConfirmSheet";
import { formatCurrency } from "../../../shared/utils/formatCurrency";

export function DeleteTransaction({ transaction, onClose }) {
  const request = useDeleteTransaction();
  const { addToast } = useToast();
  const label = transaction.notes || transaction.category;
  const amount = formatCurrency(transaction.amount);

  return <ConfirmSheet title="Delete transaction?" action="Delete" request={request} onClose={onClose}
    onConfirm={() => request.mutate(transaction.id, { onSuccess: () => {
      addToast({ type: "success", title: "Transaction deleted", message: label });
      onClose();
    } })}>
    {transaction.groupId ? `This deletes the entire ${amount} expense “${label}” for everyone in the group.` :
      `This deletes “${label}” (${amount}) from your activity.`}
  </ConfirmSheet>;
}
