"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import {
  Friend,
  StoreSpend,
  PAYMENT_METHODS,
  money,
  shortDate,
} from "@/lib/ledger";

const methodLabel = (value: string) =>
  PAYMENT_METHODS.find((m) => m.value === value)?.label || value;

const methodIcon = (value: string) =>
  PAYMENT_METHODS.find((m) => m.value === value)?.icon || "📌";

export default function SpendsPage() {
  const supabase = createClient();
  const [spends, setSpends] = useState<StoreSpend[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [userId, setUserId] = useState("");
  const [filterFriend, setFilterFriend] = useState("all");
  const [filterMonth, setFilterMonth] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const friendResult = await supabase
      .from("friends")
      .select("*")
      .eq("user_id", user.id)
      .order("name");
    const spendResult = await supabase
      .from("store_spends")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false });

    if (friendResult.error || spendResult.error) {
      setSetupNeeded(true);
      setLoading(false);
      return;
    }

    setFriends(friendResult.data || []);
    setSpends(spendResult.data || []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    queueMicrotask(() => {
      load();
    });
  }, [load]);

  async function toggleSettled(spend: StoreSpend) {
    const { error: updateError } = await supabase
      .from("store_spends")
      .update({ settled: !spend.settled })
      .eq("id", spend.id)
      .eq("user_id", userId);
    if (updateError) {
      setError(updateError.message);
    } else {
      await load();
    }
  }

  const friendName = (id: string | null) =>
    friends.find((f) => f.id === id)?.name || "Unknown friend";

  const filtered = spends.filter((spend) => {
    if (filterFriend !== "all" && spend.friend_id !== filterFriend) return false;
    if (filterMonth && !spend.date.startsWith(filterMonth)) return false;
    if (filterStatus === "open" && spend.settled) return false;
    if (filterStatus === "settled" && !spend.settled) return false;
    return true;
  });

  const iPaid = spends
    .filter((s) => !s.settled && s.paid_by_me)
    .reduce((sum, s) => sum + Number(s.amount), 0);
  const friendPaid = spends
    .filter((s) => !s.settled && !s.paid_by_me)
    .reduce((sum, s) => sum + Number(s.amount), 0);
  const months = [...new Set(spends.map((s) => s.date.slice(0, 7)))].sort().reverse();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-400">Loading store spends...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Store Spends</h1>
          <p className="text-sm text-gray-500 mt-1">
            Every store purchase you recorded with a friend.
          </p>
        </div>
        <Link
          href="/friends"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          + Record spend
        </Link>
      </div>

      {setupNeeded && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          New tables are not set up yet. Run{" "}
          <code className="font-mono text-xs">
            supabase/migrations/006_add_friends_spends_accounts.sql
          </code>{" "}
          in your Supabase SQL Editor. Your existing data stays untouched.
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-gray-500">Total recorded</p>
          <p className="text-xl font-bold mt-1">{money(spends.reduce((s, x) => s + Number(x.amount), 0))}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-gray-500">I paid for friends</p>
          <p className="text-xl font-bold text-indigo-600 mt-1">{money(iPaid)}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-gray-500">Friends paid for me</p>
          <p className="text-xl font-bold text-emerald-600 mt-1">{money(friendPaid)}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-gray-500">Net outstanding</p>
          <p className={`text-xl font-bold mt-1 ${iPaid - friendPaid >= 0 ? "text-emerald-600" : "text-red-500"}`}>
            {money(iPaid - friendPaid)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <select
          value={filterFriend}
          onChange={(e) => setFilterFriend(e.target.value)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">All friends</option>
          {friends.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <select
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">All months</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", {
                month: "long",
                year: "numeric",
              })}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">All statuses</option>
          <option value="open">Not settled</option>
          <option value="settled">Settled</option>
        </select>
        {(filterFriend !== "all" || filterMonth || filterStatus !== "all") && (
          <button
            onClick={() => {
              setFilterFriend("all");
              setFilterMonth("");
              setFilterStatus("all");
            }}
            className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
          >
            Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm">
          <p className="text-gray-400">
            {spends.length === 0
              ? "No store spends recorded yet"
              : "No spends match your filters"}
          </p>
          {spends.length === 0 && (
            <Link
              href="/friends"
              className="inline-block mt-3 text-sm font-medium text-indigo-600"
            >
              Record your first spend →
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((spend) => (
            <div
              key={spend.id}
              className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-lg">
                  {methodIcon(spend.payment_method)}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{spend.store_name || "Store"}</p>
                    <span
                      className={`text-[10px] rounded-full px-1.5 py-0.5 font-medium ${
                        spend.paid_by_me
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {spend.paid_by_me ? "I PAID" : "THEY PAID"}
                    </span>
                    {spend.settled && (
                      <span className="text-[10px] rounded-full bg-gray-200 px-1.5 py-0.5 font-medium text-gray-600">
                        SETTLED
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {friendName(spend.friend_id)} • {shortDate(spend.date)} •{" "}
                    {methodLabel(spend.payment_method)}
                    {spend.description ? ` • ${spend.description}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold">{money(spend.amount)}</span>
                <button
                  onClick={() => toggleSettled(spend)}
                  className="text-xs text-gray-400 hover:text-emerald-600"
                >
                  {spend.settled ? "Reopen" : "Settle"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
