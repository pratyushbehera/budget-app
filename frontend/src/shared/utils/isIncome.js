export function isIncome(tx, categories) {
  if (tx.groupId) return false;
  const category = categories.find(c => tx.categoryId ? c._id === tx.categoryId : c.name === tx.category);
  return (category?.type || tx.type)?.toLowerCase() === "income";
}
