import { useEffect, useState } from "react";
import { usePlan, useSavePlan } from "../services/planApi";
import { useToast } from "../contexts/ToastContext";
import {
  Edit,
  Plus,
  Trash2,

  IndianRupee,
} from "lucide-react";
import { formatCurrency } from "../shared/utils/formatCurrency";
import { categoryIconMap } from "../shared/utils/categoryIconMap";
import { AddCategory } from "../features/plan/components/AddCategory";
import { DeleteCategory } from "../features/plan/components/DeleteCategory";
import { NoPlan } from "../features/plan/components/NoPlan";
import { LoadingPage } from "../shared/components/LoadingPage";
import { useSelector } from "react-redux";
import Button from "@/shared/system/Button";
import Input from "@/shared/system/FormField/Input";

import { Landscape } from "../shared/components/Landscape";

export default function PlanPage() {
  const { category: categoryList } = useSelector((state) => state.category);
  const { addToast } = useToast();
  const { data: planData, isLoading, error, refetch } = usePlan();
  const { mutateAsync: savePlan, isPending } = useSavePlan();

  const [editableData, setEditableData] = useState({});
  const [isEditing, setIsEditing] = useState(false);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    setEditableData(planData || {});
  }, [planData]);

  const handleChange = (category, value) => {
    setEditableData((prev) => ({
      ...prev,
      [category]: value ? parseFloat(value) : 0,
    }));
  };

  const handleSavePlan = async () => {
    const plan = editableData;
    if (Object.keys(plan).length === 0) {
      addToast({
        type: "error",
        title: "Validation failed",
        message: "Please add at least one category.",
      });
      return;
    }
    try {
      await savePlan(
        { plan },
        {
          onSuccess: () => {
            addToast({
              type: "success",
              title: "Success",
              message: "Plan saved successfully.",
            });
            setIsEditing(false);
          },
          onError: (err) => {
            addToast({
              type: "error",
              title: "Failure",
              message: err?.message || "Error saving plan.",
            });
          },
        },
      );
    } catch (err) {
      addToast({
        type: "error",
        title: "Failure",
        message: err?.message || "Error saving plan.",
      });
    }
  };

  if (isLoading) {
    return <LoadingPage page="plan" />;
  }

  if (error || !planData) return <button onClick={() => refetch()}>Retry loading plan</button>;

  // 🧭 Dynamically group categories by "type" and "group"
  const groupedCategories =
    categoryList?.reduce((acc, cat) => {
      const typeName = cat.type || "Others";
      if (!acc[typeName]) acc[typeName] = {};
      const groupName = cat.group || "General";
      if (!acc[typeName][groupName]) acc[typeName][groupName] = [];
      acc[typeName][groupName].push(cat);
      return acc;
    }, {}) || {};

  // 🧮 Compute dynamic totals
  const totalPlannedIncome = categoryList
    ?.filter((cat) => cat.type === "Income")
    .reduce((sum, cat) => sum + (editableData?.[cat.name] || 0), 0);

  const totalPlannedExpense = categoryList
    ?.filter((cat) => cat.type === "Expense")
    .reduce((sum, cat) => sum + (editableData?.[cat.name] || 0), 0);

  const plannedSavings = (totalPlannedIncome || 0) - (totalPlannedExpense || 0);

  return (
    <div className="min-h-screen max-w-7xl mx-auto py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="space-y-6">
        <div className="fp-ui"><div className="heading">
          <h1>Budget Plan</h1>
          {!isEditing && Object.keys(planData).length > 0 && (
            <button onClick={() => setIsEditing(true)}><Edit />Edit plan</button>
          )}
        </div></div>

        {/* --- No plan yet --- */}
        {!isEditing && Object.keys(planData).length === 0 && (
          <NoPlan setIsEditing={setIsEditing} />
        )}

        {/* --- Edit / Create Mode --- */}
        {isEditing && (
          <div className="space-y-8 animate-fade-in">
            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4 bg-gray-50 dark:bg-gray-900/50 p-4 sm:p-6 rounded-2xl sm:rounded-[2.5rem] border border-gray-100 dark:border-gray-800">
              <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white tracking-tight">
                Monthly amounts
              </h2>
              <Button
                className="uppercase tracking-widest"
                leftIcon={<Plus size={20} />}
                onClick={() => setShowAddCategory(true)}
              >
                Add Category
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:gap-8">
              {Object.entries(groupedCategories).map(([type, groups]) => (
                <div key={type} className="space-y-6">
                  <div className="flex items-center gap-4">
                    <h2 className="text-xs font-black uppercase tracking-[0.3em] text-primary-500">
                      {type} Categories
                    </h2>
                    <div className="h-px flex-1 bg-primary-100 dark:bg-primary-900/30"></div>
                  </div>

                  {Object.entries(groups).map(([group, cats]) => (
                    <div
                      key={group}
                      className="card p-4 sm:p-8 rounded-2xl sm:rounded-[2.5rem]"
                    >
                      <h3 className="text-lg sm:text-xl font-black mb-6 text-gray-900 dark:text-white tracking-tight capitalize">
                        {group}
                      </h3>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                        {cats.map((cat) => {
                          const Icon =
                            categoryIconMap[cat.name?.toLowerCase()] ||
                            categoryIconMap["other"];
                          return (
                            <div
                              key={cat._id}
                              className="group flex flex-col gap-4 bg-gray-50/50 dark:bg-gray-800/20 p-4 sm:p-5 rounded-2xl border border-transparent hover:border-gray-200 hover:bg-white dark:hover:bg-gray-950/90 transition-all duration-300"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <div
                                    className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shadow-lg shadow-current/10 transition-transform group-hover:scale-110
                                    ${
                            type === "Income"
                              ? "bg-emerald-500 text-white"
                              : group?.toLowerCase().includes("want")
                                ? "bg-orange-500 text-white"
                                : "bg-blue-500 text-white"
                            }`}
                                  >
                                    <Icon
                                      className="w-5 h-5"
                                      strokeWidth={2.5}
                                    />
                                  </div>
                                  <span className="font-black text-gray-900 dark:text-white tracking-tight truncate max-w-[120px] sm:max-w-none">
                                    {cat.name}
                                  </span>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className="hover:text-tertiary-500"
                                  onClick={() => setDeleteTarget(cat)}
                                >
                                  <Trash2 size={16} />
                                </Button>
                              </div>
                              <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-base sm:text-lg">
                                  ₹
                                </span>
                                <Input
                                  value={editableData[cat.name] || ""}
                                  onChange={(e) =>
                                    handleChange(cat.name, e.target.value)
                                  }
                                  placeholder="0"
                                  leftIcon={<IndianRupee size="18" />}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {/* Edit Mode Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              {[
                {
                  label: "Planned Income",
                  value: totalPlannedIncome,
                  color: "emerald",
                },
                {
                  label: "Planned Expenses",
                  value: totalPlannedExpense,
                  color: "rose",
                },
                {
                  label: "Estimated Savings",
                  value: plannedSavings,
                  color: plannedSavings < 0 ? "rose" : "primary",
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`card p-6 sm:p-8 rounded-2xl sm:rounded-[2.5rem] border-b-8 border-${stat.color}-500 transition-transform hover:-translate-y-1`}
                >
                  <p className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.2em] text-gray-400 mb-2">
                    {stat.label}
                  </p>
                  <h3
                    className={
                      "text-2xl sm:text-4xl font-black tracking-tighter text-gray-900 dark:text-white"
                    }
                  >
                    {formatCurrency(stat.value)}
                  </h3>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row justify-center md:justify-end gap-3 sm:gap-4 p-4">
              <Button
                variant="secondary"
                onClick={() => {
                  setIsEditing(false);
                  setEditableData(planData || {});
                }}
              >
                Cancel
              </Button>

              <Button
                variant="primary"
                onClick={handleSavePlan}
                isLoading={isPending}
              >
                {isPending ? "Saving..." : "Save plan"}
              </Button>
            </div>
          </div>
        )}

        {/* --- Plan Dashboard (View Mode) --- */}
        {!isEditing && Object.keys(planData).length > 0 && (
          <div className="fp-ui"><article className="plan">
            <div className="hero">
              <Landscape /><span>Base monthly expense budget</span>
              <strong>{formatCurrency(totalPlannedExpense)}</strong>
              <div className="meter">
                <div>Income <span>{formatCurrency(totalPlannedIncome)}</span></div>
                <div>Projected savings <span>{formatCurrency(plannedSavings)}</span></div>
              </div>
            </div>
            <div>
              {Object.entries(groupedCategories).map(([type, groups]) => (
                <div key={type}>
                  <h2>{type} by category</h2>
                  {Object.entries(groups).map(([group, cats]) => (
                    <div key={group}>
                      <small>{group}</small>
                      {cats.map(cat => {
                        const value = planData[cat.name] || 0;
                        return <div className="row" key={cat._id}>
                          <span className="description">{cat.name}
                            {type === "Expense" && totalPlannedExpense > 0 &&
                              <small>{Math.round(value / totalPlannedExpense * 100)}% of budget</small>}
                          </span>
                          <strong>{formatCurrency(value)}</strong>
                        </div>;
                      })}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </article></div>
        )}
      </div>

      {showAddCategory && (
        <AddCategory onClose={() => setShowAddCategory(false)} />
      )}

      {deleteTarget && (
        <DeleteCategory
          category={deleteTarget}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
