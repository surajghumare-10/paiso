"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useParams } from "next/navigation";
import Calculator from "@/components/Calculator";

interface Member {
  user_id: string;
  profiles: { name: string; avatar_url?: string; email?: string } | null;
}

interface Expense {
  id: string;
  description: string;
  amount: number;
  paid_by: string;
  category: string;
  date: string;
  type: string;
  created_by: string;
  created_at: string;
  profiles?: { name: string } | null;
}

interface Balance {
  from_user: string;
  from_name: string;
  to_user: string;
  to_name: string;
  amount: number;
}

interface Settlement {
  id: string;
  from_user: string;
  to_user: string;
  amount: number;
  date: string;
  created_at: string;
  from_profile?: { name: string } | null;
  to_profile?: { name: string } | null;
}

interface Group {
  id: string;
  name: string;
  description: string | null;
  created_by: string;
}

const CATEGORIES = [
  "general",
  "food",
  "transport",
  "entertainment",
  "rent",
  "utilities",
  "travel",
  "shopping",
  "other",
];

export default function GroupDetailPage() {
  const params = useParams();
  const groupId = params.id as string;
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"expenses" | "balances" | "settle">("expenses");
  const supabase = createClient();

  // Invite state
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteMsg, setInviteMsg] = useState("");

  // Expense form state
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expenseDesc, setExpenseDesc] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("general");
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [expenseType, setExpenseType] = useState("expense");
  const [expensePaidBy, setExpensePaidBy] = useState("");
  const [splitType, setSplitType] = useState<"equal" | "exact">("equal");
  const [splitAmounts, setSplitAmounts] = useState<Record<string, string>>({});
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [creatingExpense, setCreatingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState("");

  const loadData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const { data: groupData } = await supabase
      .from("groups")
      .select("*")
      .eq("id", groupId)
      .single();
    setGroup(groupData);

    const { data: membersData } = await supabase
      .from("group_members")
      .select("user_id, profiles(name, avatar_url)")
      .eq("group_id", groupId);
    const normalizedMembers = (membersData || []).map((m) => ({
      ...m,
      profiles: Array.isArray(m.profiles) ? m.profiles[0] : m.profiles,
    }));
    setMembers(normalizedMembers);

    const { data: expensesData } = await supabase
      .from("expenses")
      .select("*, profiles(name)")
      .eq("group_id", groupId)
      .order("date", { ascending: false });
    const normalizedExpenses = (expensesData || []).map((e) => ({
      ...e,
      profiles: Array.isArray(e.profiles) ? e.profiles[0] : e.profiles,
    }));
    setExpenses(normalizedExpenses);

    const { data: balancesData } = await supabase.rpc("get_group_balances", {
      target_group_id: groupId,
    });
    setBalances(balancesData || []);

    const { data: settlementsData } = await supabase
      .from("settlements")
      .select("*")
      .eq("group_id", groupId)
      .order("date", { ascending: false });

    // Fetch profiles for settlements
    if (settlementsData && settlementsData.length > 0) {
      const userIds = [
        ...new Set([
          ...settlementsData.map((s) => s.from_user),
          ...settlementsData.map((s) => s.to_user),
        ]),
      ];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, name")
        .in("id", userIds);

      const profileMap = new Map(
        profiles?.map((p) => [p.id, p.name]) || []
      );

      setSettlements(
        settlementsData.map((s) => ({
          ...s,
          from_profile: { name: profileMap.get(s.from_user) || "Unknown" },
          to_profile: { name: profileMap.get(s.to_user) || "Unknown" },
        }))
      );
    } else {
      setSettlements([]);
    }

    // Initialize selected members
    setSelectedMembers(membersData?.map((m) => m.user_id) || []);
    setLoading(false);
  }, [groupId, supabase]);

  useEffect(() => {
    queueMicrotask(() => {
      loadData();
    });
  }, [loadData]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviting(true);
    setInviteMsg("");

    const { error } = await supabase.from("group_invites").insert({
      group_id: groupId,
      email: inviteEmail,
      invited_by: userId,
    });

    if (error) {
      setInviteMsg(`Error: ${error.message}`);
    } else {
      setInviteMsg(`Invite sent to ${inviteEmail}`);
      setInviteEmail("");
    }
    setInviting(false);
  }

  async function handleCreateExpense(e: React.FormEvent) {
    e.preventDefault();
    setCreatingExpense(true);
    setExpenseError("");

    const amount = parseFloat(expenseAmount);
    if (isNaN(amount) || amount <= 0) {
      setExpenseError("Amount must be a positive number");
      setCreatingExpense(false);
      return;
    }

    if (selectedMembers.length === 0) {
      setExpenseError("Select at least one member");
      setCreatingExpense(false);
      return;
    }

    // Validate splits
    if (splitType === "exact") {
      const total = Object.values(splitAmounts).reduce(
        (sum, v) => sum + (parseFloat(v) || 0),
        0
      );
      if (Math.abs(total - amount) > 0.01) {
        setExpenseError(
          `Split amounts (₹${total.toFixed(2)}) must equal the total (₹${amount.toFixed(2)})`
        );
        setCreatingExpense(false);
        return;
      }
    }

    // Create expense
    const { data: expense, error } = await supabase
      .from("expenses")
      .insert({
        group_id: groupId,
        description: expenseDesc,
        amount,
        paid_by: expensePaidBy,
        category: expenseCategory,
        date: expenseDate,
        type: expenseType,
        created_by: userId,
      })
      .select()
      .single();

    if (error) {
      setExpenseError(error.message);
      setCreatingExpense(false);
      return;
    }

    // Create splits
    const splits = selectedMembers.map((memberId) => {
      let amountOwed: number;
      if (memberId === expensePaidBy) {
        amountOwed = 0;
      } else if (splitType === "equal") {
        amountOwed = amount / selectedMembers.length;
      } else {
        amountOwed = parseFloat(splitAmounts[memberId]) || 0;
      }
      return {
        expense_id: expense.id,
        user_id: memberId,
        amount_owed: amountOwed,
      };
    });

    await supabase.from("expense_splits").insert(splits);

    // Reset form
    setShowExpenseForm(false);
    setEditingExpenseId(null);
    setExpenseDesc("");
    setExpenseAmount("");
    setExpenseCategory("general");
    setExpenseDate(new Date().toISOString().split("T")[0]);
    setExpenseType("expense");
    setSplitAmounts({});
    setCreatingExpense(false);

    loadData();
  }

  function startEditExpense(expense: Expense) {
    setEditingExpenseId(expense.id);
    setExpenseDesc(expense.description);
    setExpenseAmount(String(expense.amount));
    setExpenseCategory(expense.category);
    setExpenseDate(expense.date);
    setExpenseType(expense.type || "expense");
    setExpensePaidBy(expense.paid_by);
    setShowExpenseForm(true);
    setExpenseError("");
  }

  async function handleDeleteExpense(expenseId: string) {
    if (!confirm("Delete this expense?")) return;
    await supabase.from("expense_splits").delete().eq("expense_id", expenseId);
    await supabase.from("expenses").delete().eq("id", expenseId);
    loadData();
  }

  async function handleSettleUp(fromUser: string, toUser: string, amount: number) {
    await supabase.from("settlements").insert({
      group_id: groupId,
      from_user: fromUser,
      to_user: toUser,
      amount,
    });

    // Mark relevant splits as settled
    const { data: expenseIds } = await supabase
      .from("expenses")
      .select("id")
      .eq("group_id", groupId)
      .eq("paid_by", toUser);

    if (expenseIds && expenseIds.length > 0) {
      await supabase
        .from("expense_splits")
        .update({ settled: true })
        .in(
          "id",
          (
            await supabase
              .from("expense_splits")
              .select("id")
              .in("expense_id", expenseIds.map((e) => e.id))
              .eq("user_id", fromUser)
              .eq("settled", false)
          ).data?.map((s) => s.id) || []
        );
    }

    loadData();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-400">Loading group...</div>
      </div>
    );
  }

  if (!group) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-400">Group not found</p>
      </div>
    );
  }

  const memberMap = new Map(members.map((m) => [m.user_id, m]));

  return (
    <div className="space-y-6">
      {/* Group Header */}
      <div>
        <h1 className="text-2xl font-bold">{group.name}</h1>
        {group.description && (
          <p className="text-gray-500 mt-1">{group.description}</p>
        )}
      </div>

      {/* Invite */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h2 className="font-semibold mb-3">Invite member</h2>
        <form onSubmit={handleInvite} className="flex gap-2">
          <input
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            placeholder="friend@email.com"
          />
          <button
            type="submit"
            disabled={inviting}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {inviting ? "Inviting..." : "Invite"}
          </button>
        </form>
        {inviteMsg && (
          <p className="text-sm mt-2 text-gray-600">{inviteMsg}</p>
        )}
      </div>

      {/* Members */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h2 className="font-semibold mb-3">
          Members ({members.length})
        </h2>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <div
              key={m.user_id}
              className="flex items-center gap-2 bg-gray-100 rounded-full px-3 py-1.5"
            >
              <div className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center">
                {(m.profiles?.name || "?")[0]?.toUpperCase()}
              </div>
              <span className="text-sm">
                {m.profiles?.name || "Unknown"}
                {m.user_id === group.created_by && (
                  <span className="text-xs text-gray-400 ml-1">(admin)</span>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200">
        {(["expenses", "balances", "settle"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
              tab === t
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {t === "expenses" && "Expenses"}
            {t === "balances" && "Balances"}
            {t === "settle" && "Settlements"}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "expenses" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => {
                if (showExpenseForm) {
                  setEditingExpenseId(null);
                  setExpenseDesc("");
                  setExpenseAmount("");
                  setExpenseCategory("general");
                  setExpenseDate(new Date().toISOString().split("T")[0]);
                  setExpenseType("expense");
                  setSplitAmounts({});
                }
                setShowExpenseForm(!showExpenseForm);
              }}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              {showExpenseForm ? "Cancel" : "+ Add Expense"}
            </button>
          </div>

          {showExpenseForm && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h3 className="font-semibold mb-4">{editingExpenseId ? "Edit Expense" : "New Expense"}</h3>
              {expenseError && (
                <div className="bg-red-50 text-red-700 text-sm rounded-lg p-3 mb-4">
                  {expenseError}
                </div>
              )}
              <form onSubmit={handleCreateExpense} className="space-y-4">
                {/* Expense / Income toggle */}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setExpenseType("expense")}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                      expenseType === "expense"
                        ? "bg-red-100 text-red-700 border-2 border-red-300"
                        : "bg-gray-100 text-gray-500 border-2 border-transparent"
                    }`}
                  >
                    💸 Expense
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseType("income")}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                      expenseType === "income"
                        ? "bg-green-100 text-green-700 border-2 border-green-300"
                        : "bg-gray-100 text-gray-500 border-2 border-transparent"
                    }`}
                  >
                    💰 Income
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      required
                      value={expenseDesc}
                      onChange={(e) => setExpenseDesc(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="Dinner, Uber, etc."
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
                      value={expenseAmount}
                      onChange={(e) => setExpenseAmount(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="0.00"
                    />
                    <Calculator value={expenseAmount} onChange={setExpenseAmount} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Category
                    </label>
                    <select
                      value={expenseCategory}
                      onChange={(e) => setExpenseCategory(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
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
                      value={expenseDate}
                      onChange={(e) => setExpenseDate(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Paid by
                    </label>
                    <select
                      required
                      value={expensePaidBy}
                      onChange={(e) => setExpensePaidBy(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    >
                      <option value="">Select member</option>
                      {members.map((m) => (
                        <option key={m.user_id} value={m.user_id}>
                          {m.profiles?.name || "Unknown"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Split type
                    </label>
                    <select
                      value={splitType}
                      onChange={(e) =>
                        setSplitType(e.target.value as "equal" | "exact")
                      }
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    >
                      <option value="equal">Equal</option>
                      <option value="exact">Exact amounts</option>
                    </select>
                  </div>
                </div>

                {/* Member selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Split between
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {members.map((m) => (
                      <label
                        key={m.user_id}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm cursor-pointer transition-colors ${
                          selectedMembers.includes(m.user_id)
                            ? "bg-indigo-100 text-indigo-700"
                            : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedMembers.includes(m.user_id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedMembers([...selectedMembers, m.user_id]);
                            } else {
                              setSelectedMembers(
                                selectedMembers.filter((id) => id !== m.user_id)
                              );
                            }
                          }}
                          className="hidden"
                        />
                        {m.profiles?.name || "Unknown"}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Exact split amounts */}
                {splitType === "exact" && (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Amount per person
                    </label>
                    {selectedMembers.map((memberId) => {
                      const member = memberMap.get(memberId);
                      return (
                        <div key={memberId} className="flex items-center gap-2">
                          <span className="text-sm w-32 truncate">
                            {member?.profiles?.name || "Unknown"}
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={splitAmounts[memberId] || ""}
                            onChange={(e) =>
                              setSplitAmounts({
                                ...splitAmounts,
                                [memberId]: e.target.value,
                              })
                            }
                            className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                            placeholder="0.00"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={creatingExpense}
                  className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {creatingExpense ? "Saving..." : editingExpenseId ? "Save changes" : "Create expense"}
                </button>
              </form>
            </div>
          )}

          {expenses.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center">
              <p className="text-gray-400">No expenses yet</p>
            </div>
          ) : (
            <div className="space-y-2">
              {expenses.map((expense) => (
                <div
                  key={expense.id}
                  className="bg-white rounded-xl shadow-sm border border-gray-200 p-4"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{expense.description}</p>
                        {expense.type === "income" && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-green-100 text-green-700">INCOME</span>
                        )}
                      </div>
                      <p className="text-sm text-gray-500 mt-1">
                        Paid by {expense.profiles?.name || "Unknown"} •{" "}
                        {new Date(expense.date).toLocaleDateString("en-IN")} •{" "}
                        <span className="capitalize">{expense.category}</span>
                      </p>
                    </div>
                    <div className="text-right flex items-center gap-2">
                      <p className={`text-lg font-bold ${(expense.type || "expense") === "income" ? "text-green-600" : "text-indigo-600"}`}>
                        ₹{Number(expense.amount).toFixed(2)}
                      </p>
                      {expense.created_by === userId && (
                        <div className="flex flex-col gap-1">
                          <button
                            onClick={() => startEditExpense(expense)}
                            className="text-xs text-gray-400 hover:text-indigo-500"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteExpense(expense.id)}
                            className="text-xs text-gray-400 hover:text-red-500"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "balances" && (
        <div className="space-y-4">
          {balances.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center">
              <p className="text-gray-400">No outstanding balances</p>
            </div>
          ) : (
            balances.map((b, i) => (
              <div
                key={i}
                className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-red-100 text-red-600 text-sm font-bold flex items-center justify-center">
                    {(b.from_name || "?")[0]?.toUpperCase()}
                  </div>
                  <span className="text-sm">
                    <span className="font-medium">{b.from_name}</span>
                    <span className="text-gray-400"> owes </span>
                    <span className="font-medium">{b.to_name}</span>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-red-500">
                    ₹{Number(b.amount).toFixed(2)}
                  </span>
                  {b.from_user === userId && (
                    <button
                      onClick={() =>
                        handleSettleUp(b.from_user, b.to_user, Number(b.amount))
                      }
                      className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700"
                    >
                      Settle
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "settle" && (
        <div className="space-y-4">
          {settlements.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center">
              <p className="text-gray-400">No settlements yet</p>
            </div>
          ) : (
            settlements.map((s) => (
              <div
                key={s.id}
                className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex items-center justify-between"
              >
                <div>
                  <p className="text-sm">
                    <span className="font-medium">{s.from_profile?.name}</span>
                    <span className="text-gray-400"> paid </span>
                    <span className="font-medium">{s.to_profile?.name}</span>
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {new Date(s.date).toLocaleDateString("en-IN")}
                  </p>
                </div>
                <span className="font-bold text-green-600">
                  ₹{Number(s.amount).toFixed(2)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
