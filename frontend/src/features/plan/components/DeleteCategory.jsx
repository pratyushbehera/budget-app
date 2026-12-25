import { useDeleteCategory } from "../../../services/categoryApi";
import { ConfirmSheet } from "../../../shared/components/ConfirmSheet";

export function DeleteCategory({ category, onClose }) {
  const remove = useDeleteCategory();
  return <ConfirmSheet title="Delete category?" action="Delete" request={remove} onClose={onClose}
    onConfirm={() => remove.mutate(category._id, { onSuccess: onClose })}>
    Remove “{category.name}” from your categories? This cannot be undone.
  </ConfirmSheet>;
}
