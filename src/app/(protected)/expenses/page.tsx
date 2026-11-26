"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Calculator from "@/components/Calculator";

interface Expense {
  id: string;
  description: string;
  amount: number;
  category: string;
  date: string;
  type: string;
  created_at: string;
}

interface CategoryTotal {
  category: string;
  total: number;
  count: number;
}

const CATEGORIES = [
  "food",
  "transport",
  "entertainment",
  "rent",
  "utilities",
  "travel",
  "shopping",
  "health",
  "education",
  "groceries",
  "salary",
  "gift",
  "general",
  "other",
];

const CATEGORY_ICONS: Record<string, string> = {
  food: "🍔",
  transport: "🚗",
  entertainment: "🎬",
  rent: "🏠",
  utilities: "💡",
  travel: "✈️",
  shopping: "🛍️",
  health: "🏥",
  education: "📚",
  groceries: "🛒",
  salary: "💰",
  gift: "🎁",
  general: "📁",
  other: "📌",
};

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("general");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [type, setType] = useState("expense");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterMonth, setFilterMonth] = useState("");
  const supabase = createClient();

  const loadExpenses = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("expenses")
      .select("*")
      .is("group_id", null)
      .eq("created_by", user.id)
      .order("date", { ascending: false });

    setExpenses(data || []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    queueMicrotask(() => {
      loadExpenses();
    });
  }, [loadExpenses]);

  function resetForm() {
    setDescription("");
    setAmount("");
    setCategory("general");
    setDate(new Date().toISOString().split("T")[0]);
    setType("expense");
    setEditingId(null);
    setShowForm(false);
    setError("");
  }

  function startEdit(expense: Expense) {
    setDescription(expense.description);
    setAmount(String(expense.amount));
    setCategory(expense.category);
    setDate(expense.date);
    setType(expense.type || "expense");
    setEditingId(expense.id);
    setShowForm(true);
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) {
      setError("Amount must be a positive number");
      setSaving(false);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    if (editingId) {
      const { error: updateError } = await supabase
        .from("expenses")
        .update({
          description,
          amount: amt,
          category,
          date,
          type,
        })
        .eq("id", editingId)
        .eq("created_by", user.id);

      if (updateError) {
        setError(updateError.message);
        setSaving(false);
        return;
      }
    } else {
      const { error: insertError } = await supabase.from("expenses").insert({
        description,
        amount: amt,
        category,
        date,
        type,
        paid_by: user.id,
        created_by: user.id,
      });

      if (insertError) {
        setError(insertError.message);
        setSaving(false);
        return;
      }
    }

    resetForm();
    setSaving(false);
    loadExpenses();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this entry?")) return;
    await supabase.from("expense_splits").delete().eq("expense_id", id);
    await supabase.from("expenses").delete().eq("id", id);
    loadExpenses();
  }

  const filtered = expenses.filter((e) => {
    if (filterCategory !== "all" && e.category !== filterCategory) return false;
    if (filterMonth && !e.date.startsWith(filterMonth)) return false;
    return true;
  });

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const thisMonthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}`;
  const thisMonthExpenses = expenses.filter(
    (e) => e.date.startsWith(thisMonthKey) && (e.type || "expense") === "expense"
  );
  const thisMonthIncome = expenses.filter(
    (e) => e.date.startsWith(thisMonthKey) && e.type === "income"
  );
  const totalExpenses = thisMonthExpenses.reduce(
    (sum, e) => sum + Number(e.amount),
    0
  );
  const totalIncome = thisMonthIncome.reduce(
    (sum, e) => sum + Number(e.amount),
    0
  );
  const totalFiltered = filtered
    .filter((e) => (e.type || "expense") === "expense")
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const totalFilteredIncome = filtered
    .filter((e) => e.type === "income")
    .reduce((sum, e) => sum + Number(e.amount), 0);

  const categoryTotals: CategoryTotal[] = [];
  for (const e of filtered) {
    const existing = categoryTotals.find((c) => c.category === e.category);
    if (existing) {
      existing.total += Number(e.amount);
      existing.count += 1;
    } else {
      categoryTotals.push({
        category: e.category,
        total: Number(e.amount),
        count: 1,
      });
    }
  }
  categoryTotals.sort((a, b) => b.total - a.total);
  const maxCat = Math.max(...categoryTotals.map((c) => c.total), 1);

  const monthTrend: { key: string; label: string; expense: number; income: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(currentYear, currentMonth - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear().toString().slice(2)}`;
    const expenses_of_month = expenses.filter(
      (e) => e.date.startsWith(key) && (e.type || "expense") === "expense"
    );
    const income_of_month = expenses.filter(
      (e) => e.date.startsWith(key) && e.type === "income"
    );
    monthTrend.push({
      key,
      label,
      expense: expenses_of_month.reduce((s, e) => s + Number(e.amount), 0),
      income: income_of_month.reduce((s, e) => s + Number(e.amount), 0),
    });
  }
  const maxMonth = Math.max(
    ...monthTrend.map((m) => Math.max(m.expense, m.income)),
    1
  );

  const uniqueMonths = [
    ...new Set(expenses.map((e) => e.date.slice(0, 7))),
  ].sort().reverse();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-400">Loading expenses...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">My Expenses</h1>
        <button
          onClick={() => {
            resetForm();
            setShowForm(!showForm);
          }}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          {showForm ? "Cancel" : "+ Add Entry"}
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="font-semibold mb-4">
            {editingId ? "Edit Entry" : "New Entry"}
          </h2>
          {error && (
            <div className="bg-red-50 text-red-700 text-sm rounded-lg p-3 mb-4">
              {error}
            </div>
          )}

          {/* Expense / Income toggle */}
          <div className="flex gap-2 mb-4">
            <button
              type="button"
              onClick={() => setType("expense")}
              className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                type === "expense"
                  ? "bg-red-100 text-red-700 border-2 border-red-300"
                  : "bg-gray-100 text-gray-500 border-2 border-transparent"
              }`}
            >
              💸 I Spent
            </button>
            <button
              type="button"
              onClick={() => setType("income")}
              className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                type === "income"
                  ? "bg-green-100 text-green-700 border-2 border-green-300"
                  : "bg-gray-100 text-gray-500 border-2 border-transparent"
              }`}
            >
              💰 I Received
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  placeholder={
                    type === "income"
                      ? "Pocket money, salary, gift..."
                      : "Coffee, Uber ride, shopping..."
                  }
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Amount (₹)
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  placeholder="0.00"
                />
                <Calculator value={amount} onChange={setAmount} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_ICONS[c]}{" "}
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving
                  ? editingId
                    ? "Saving..."
                    : "Adding..."
                  : editingId
                  ? "Save changes"
                  : type === "income"
                  ? "Add income"
                  : "Add expense"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-gray-300 px-6 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <p className="text-xs text-gray-500">Spent this month</p>
          <p className="text-xl font-bold text-red-500 mt-1">
            ₹{totalExpenses.toFixed(2)}
          </p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <p className="text-xs text-gray-500">Received this month</p>
          <p className="text-xl font-bold text-green-600 mt-1">
            ₹{totalIncome.toFixed(2)}
          </p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <p className="text-xs text-gray-500">Net this month</p>
          <p
            className={`text-xl font-bold mt-1 ${
              totalIncome - totalExpenses >= 0 ? "text-green-600" : "text-red-500"
            }`}
          >
            ₹{(totalIncome - totalExpenses).toFixed(2)}
          </p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <p className="text-xs text-gray-500">Entries ({filtered.length})</p>
          <p className="text-xl font-bold mt-1">
            <span className="text-red-500">₹{totalFiltered.toFixed(0)}</span>
            <span className="text-gray-300 text-sm mx-1">/</span>
            <span className="text-green-600 text-base">₹{totalFilteredIncome.toFixed(0)}</span>
          </p>
        </div>
      </div>

      {/* Monthly Trend */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h2 className="font-semibold mb-4">Monthly Trend (6 Months)</h2>
        {monthTrend.every((m) => m.expense === 0 && m.income === 0) ? (
          <p className="text-gray-400 text-sm">No entries yet</p>
        ) : (
          <div className="space-y-3">
            {monthTrend.map((m) => {
              const expPct = (m.expense / maxMonth) * 100;
              const incPct = (m.income / maxMonth) * 100;
              return (
                <div key={m.key}>
                  <div className="flex items-center gap-3 mb-1">
                    <span className="text-xs text-gray-500 w-12 shrink-0 font-medium">
                      {m.label}
                    </span>
                    <div className="flex-1 space-y-1">
                      {m.expense > 0 && (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-100 rounded-full h-4 overflow-hidden relative">
                            <div
                              className="bg-red-400 h-full rounded-full"
                              style={{ width: `${Math.max(expPct, 3)}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-red-500 w-16 text-right">
                            -₹{m.expense.toFixed(0)}
                          </span>
                        </div>
                      )}
                      {m.income > 0 && (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-100 rounded-full h-4 overflow-hidden relative">
                            <div
                              className="bg-green-400 h-full rounded-full"
                              style={{ width: `${Math.max(incPct, 3)}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-green-600 w-16 text-right">
                            +₹{m.income.toFixed(0)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div className="flex gap-4 mt-3 text-xs text-gray-400">
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-red-400" /> Spent
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-green-400" /> Received
          </span>
        </div>
      </div>

      {/* Category Breakdown */}
      {categoryTotals.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <h2 className="font-semibold mb-4">By Category</h2>
          <div className="space-y-3">
            {categoryTotals.map((c) => {
              const pct = (c.total / maxCat) * 100;
              return (
                <div key={c.category} className="flex items-center gap-3">
                  <span className="text-lg w-7 text-center shrink-0">
                    {CATEGORY_ICONS[c.category] || "📌"}
                  </span>
                  <span className="text-sm w-24 truncate font-medium">
                    {c.category.charAt(0).toUpperCase() + c.category.slice(1)}
                  </span>
                  <div className="flex-1 bg-gray-100 rounded-full h-5 overflow-hidden relative">
                    <div
                      className="bg-indigo-400 h-full rounded-full"
                      style={{ width: `${Math.max(pct, 3)}%` }}
                    />
                  </div>
                  <span className="text-xs text-gray-400 w-8 text-right">
                    {c.count}x
                  </span>
                  <span className="text-sm font-bold w-20 text-right">
                    ₹{c.total.toFixed(0)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
        >
          <option value="all">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_ICONS[c]} {c.charAt(0).toUpperCase() + c.slice(1)}
            </option>
          ))}
        </select>
        <select
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
        >
          <option value="">All months</option>
          {uniqueMonths.map((m) => {
            const [y, mo] = m.split("-");
            const label = new Date(
              parseInt(y),
              parseInt(mo) - 1
            ).toLocaleDateString("en-IN", {
              month: "long",
              year: "numeric",
            });
            return (
              <option key={m} value={m}>
                {label}
              </option>
            );
          })}
        </select>
        {(filterCategory !== "all" || filterMonth) && (
          <button
            onClick={() => {
              setFilterCategory("all");
              setFilterMonth("");
            }}
            className="text-sm text-indigo-600 hover:text-indigo-700 font-medium"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Expense List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center">
          <p className="text-gray-400 mb-2">
            {expenses.length === 0
              ? "No entries yet"
              : "No entries match your filters"}
          </p>
          {expenses.length === 0 && (
            <p className="text-sm text-gray-400">
              Tap &quot;+ Add Entry&quot; to start tracking
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((expense) => {
            const isIncome = expense.type === "income";
            return (
              <div
                key={expense.id}
                className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="text-xl">
                    {CATEGORY_ICONS[expense.category] || "📌"}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{expense.description}</p>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                          isIncome
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {isIncome ? "INCOME" : "SPENT"}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500">
                      {new Date(expense.date).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      •{" "}
                      {expense.category.charAt(0).toUpperCase() +
                        expense.category.slice(1)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-bold ${
                      isIncome ? "text-green-600" : "text-red-500"
                    }`}
                  >
                    {isIncome ? "+" : "-"}₹{Number(expense.amount).toFixed(2)}
                  </span>
                  <button
                    onClick={() => startEdit(expense)}
                    className="text-gray-300 hover:text-indigo-500 transition-colors"
                    title="Edit"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDelete(expense.id)}
                    className="text-gray-300 hover:text-red-500 transition-colors"
                    title="Delete"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
