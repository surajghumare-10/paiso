"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

interface Group {
  id: string;
  name: string;
  description: string | null;
  group_members: { user_id: string }[];
}

interface Balance {
  from_user: string;
  from_name: string;
  to_user: string;
  to_name: string;
  amount: number;
}

interface PersonalExpense {
  id: string;
  description: string;
  amount: number;
  category: string;
  date: string;
  type: string;
}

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

export default function DashboardPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [personalExpenses, setPersonalExpenses] = useState<PersonalExpense[]>([]);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);

      const memberships = await supabase
        .from("group_members")
        .select("group_id")
        .eq("user_id", user.id);

      const groupIds = memberships.data?.map((m) => m.group_id) || [];

      if (groupIds.length > 0) {
        const { data: groupsData } = await supabase
          .from("groups")
          .select("*, group_members(user_id)")
          .in("id", groupIds);
        setGroups(groupsData || []);

        const allBalances: Balance[] = [];
        for (const group of groupsData || []) {
          const { data } = await supabase.rpc("get_group_balances", {
            target_group_id: group.id,
          });
          if (data) allBalances.push(...data);
        }
        setBalances(allBalances);
      }

      const { data: personalData } = await supabase
        .from("expenses")
        .select("id, description, amount, category, date, type")
        .is("group_id", null)
        .eq("created_by", user.id)
        .order("date", { ascending: false });

      setPersonalExpenses(personalData || []);
      setLoading(false);
    }
    load();
  }, [supabase]);

  let totalOwedToMe = 0;
  let totalIOwe = 0;
  for (const b of balances) {
    if (b.to_user === userId) totalOwedToMe += Number(b.amount);
    if (b.from_user === userId) totalIOwe += Number(b.amount);
  }

  const now = new Date();
  const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const monthSpent = personalExpenses
    .filter((e) => e.date.startsWith(thisMonthKey) && (e.type || "expense") === "expense")
    .reduce((s, e) => s + Number(e.amount), 0);
  const monthReceived = personalExpenses
    .filter((e) => e.date.startsWith(thisMonthKey) && e.type === "income")
    .reduce((s, e) => s + Number(e.amount), 0);
  const totalSpent = personalExpenses
    .filter((e) => (e.type || "expense") === "expense")
    .reduce((s, e) => s + Number(e.amount), 0);
  const totalReceived = personalExpenses
    .filter((e) => e.type === "income")
    .reduce((s, e) => s + Number(e.amount), 0);

  const recentEntries = personalExpenses.slice(0, 5);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-400">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="flex gap-2">
          <Link
            href="/expenses"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            + Entry
          </Link>
          <Link
            href="/groups"
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            + Group
          </Link>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <p className="text-xs text-gray-500">Spent this month</p>
          <p className="text-xl font-bold text-red-500 mt-1">
            ₹{monthSpent.toFixed(2)}
          </p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <p className="text-xs text-gray-500">Received this month</p>
          <p className="text-xl font-bold text-green-600 mt-1">
            ₹{monthReceived.toFixed(2)}
          </p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <p className="text-xs text-gray-500">Owed to you</p>
          <p className="text-xl font-bold text-green-600 mt-1">
            ₹{totalOwedToMe.toFixed(2)}
          </p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <p className="text-xs text-gray-500">You owe</p>
          <p className="text-xl font-bold text-red-500 mt-1">
            ₹{totalIOwe.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Overall Summary */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h2 className="font-semibold mb-3">Overall Summary</h2>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-xs text-gray-500">Total Spent</p>
            <p className="text-lg font-bold text-red-500">₹{totalSpent.toFixed(0)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Total Received</p>
            <p className="text-lg font-bold text-green-600">₹{totalReceived.toFixed(0)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Balance</p>
            <p
              className={`text-lg font-bold ${
                totalReceived - totalSpent >= 0 ? "text-green-600" : "text-red-500"
              }`}
            >
              ₹{(totalReceived - totalSpent).toFixed(0)}
            </p>
          </div>
        </div>
      </div>

      {/* Active Balances */}
      {balances.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <h2 className="font-semibold mb-3">Active Balances</h2>
          <div className="space-y-2">
            {balances.map((b, i) => (
              <div
                key={i}
                className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0"
              >
                <span className="text-sm">
                  <span className="font-medium">{b.from_name}</span>
                  <span className="text-gray-400"> owes </span>
                  <span className="font-medium">{b.to_name}</span>
                </span>
                <span className="text-sm font-bold text-red-500">
                  ₹{Number(b.amount).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Entries */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Recent Entries</h2>
          <Link
            href="/expenses"
            className="text-sm text-indigo-600 hover:text-indigo-700 font-medium"
          >
            View all →
          </Link>
        </div>
        {recentEntries.length === 0 ? (
          <p className="text-gray-400 text-sm">
            No entries yet.{" "}
            <Link href="/expenses" className="text-indigo-600 font-medium">
              Add one
            </Link>
          </p>
        ) : (
          <div className="space-y-2">
            {recentEntries.map((entry) => {
              const isIncome = entry.type === "income";
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0"
                >
                  <div className="flex items-center gap-2">
                    <span>{CATEGORY_ICONS[entry.category] || "📌"}</span>
                    <div>
                      <p className="text-sm font-medium">{entry.description}</p>
                      <p className="text-xs text-gray-400">
                        {new Date(entry.date).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-bold ${
                      isIncome ? "text-green-600" : "text-red-500"
                    }`}
                  >
                    {isIncome ? "+" : "-"}₹{Number(entry.amount).toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Groups */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Groups</h2>
          <Link
            href="/groups"
            className="text-sm text-indigo-600 hover:text-indigo-700 font-medium"
          >
            View all →
          </Link>
        </div>
        {groups.length === 0 ? (
          <p className="text-gray-400 text-sm">No groups yet</p>
        ) : (
          <div className="space-y-2">
            {groups.slice(0, 3).map((group) => (
              <Link
                key={group.id}
                href={`/groups/${group.id}`}
                className="flex items-center justify-between py-3 px-3 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <div>
                  <p className="font-medium">{group.name}</p>
                  {group.description && (
                    <p className="text-sm text-gray-500">{group.description}</p>
                  )}
                </div>
                <span className="text-sm text-gray-400">
                  {group.group_members?.length || 0} members
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
