"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Calculator from "@/components/Calculator";
import {
  Friend,
  StoreSpend,
  PAYMENT_METHODS,
  buildShareMessage,
  buildWhatsAppUrl,
  friendNet,
  money,
  shortDate,
} from "@/lib/ledger";

export default function FriendsPage() {
  const supabase = createClient();
  const [friends, setFriends] = useState<Friend[]>([]);
  const [spends, setSpends] = useState<StoreSpend[]>([]);
  const [userId, setUserId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [showFriendForm, setShowFriendForm] = useState(false);
  const [showSpendForm, setShowSpendForm] = useState(false);
  const [friendName, setFriendName] = useState("");
  const [friendPhone, setFriendPhone] = useState("");
  const [friendEmail, setFriendEmail] = useState("");
  const [storeName, setStoreName] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [paidByMe, setPaidByMe] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [note, setNote] = useState("");
  const [spendFriendId, setSpendFriendId] = useState("");
  const [editingSpendId, setEditingSpendId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState("");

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

    const nextFriends = friendResult.data || [];
    const nextSpends = spendResult.data || [];
    setFriends(nextFriends);
    setSpends(nextSpends);
    setSelectedId((current) =>
      current && nextFriends.some((f) => f.id === current)
        ? current
        : nextFriends[0]?.id || ""
    );
    setSpendFriendId((current) =>
      current && nextFriends.some((f) => f.id === current)
        ? current
        : nextFriends[0]?.id || ""
    );
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    queueMicrotask(() => {
      load();
    });
  }, [load]);

  function resetFriendForm() {
    setFriendName("");
    setFriendPhone("");
    setFriendEmail("");
    setShowFriendForm(false);
    setError("");
  }

  function resetSpendForm() {
    setStoreName("");
    setDescription("");
    setAmount("");
    setDate(new Date().toISOString().split("T")[0]);
    setPaidByMe(true);
    setPaymentMethod("cash");
    setNote("");
    setEditingSpendId(null);
    setShowSpendForm(false);
    setError("");
  }

  async function handleAddFriend(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    if (!friendName.trim()) {
      setError("Enter a name for your friend");
      setSaving(false);
      return;
    }

    const { error: insertError } = await supabase.from("friends").insert({
      user_id: userId,
      name: friendName.trim(),
      phone: friendPhone.trim() || null,
      email: friendEmail.trim() || null,
    });

    if (insertError) {
      setError(insertError.message);
    } else {
      resetFriendForm();
      await load();
    }
    setSaving(false);
  }

  async function handleSaveSpend(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const parsed = parseFloat(amount);
    if (isNaN(parsed) || parsed <= 0) {
      setError("Amount must be a positive number");
      setSaving(false);
      return;
    }
    if (!spendFriendId) {
      setError("Add a friend before recording a store spend");
      setSaving(false);
      return;
    }

    const payload = {
      user_id: userId,
      friend_id: spendFriendId,
      store_name: storeName.trim(),
      description: description.trim(),
      amount: parsed,
      date,
      paid_by_me: paidByMe,
      payment_method: paymentMethod,
      note: note.trim() || null,
    };

    const result = editingSpendId
      ? await supabase
          .from("store_spends")
          .update(payload)
          .eq("id", editingSpendId)
          .eq("user_id", userId)
      : await supabase.from("store_spends").insert(payload);

    if (result.error) {
      setError(result.error.message);
    } else {
      setSelectedId(spendFriendId);
      resetSpendForm();
      await load();
    }
    setSaving(false);
  }

  function startEditSpend(spend: StoreSpend) {
    setEditingSpendId(spend.id);
    setSpendFriendId(spend.friend_id || "");
    setStoreName(spend.store_name);
    setDescription(spend.description);
    setAmount(String(spend.amount));
    setDate(spend.date);
    setPaidByMe(spend.paid_by_me);
    setPaymentMethod(spend.payment_method);
    setNote(spend.note || "");
    setShowSpendForm(true);
    setError("");
  }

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

  function shareOnWhatsApp(friend: Friend) {
    const message = buildShareMessage(
      friend.name,
      spends.filter((s) => s.friend_id === friend.id)
    );
    window.open(
      buildWhatsAppUrl(friend.phone, message),
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function copySummary(friend: Friend) {
    const message = buildShareMessage(
      friend.name,
      spends.filter((s) => s.friend_id === friend.id)
    );
    await navigator.clipboard.writeText(message);
    setCopiedId(friend.id);
    setTimeout(() => setCopiedId(""), 2000);
  }

  const selectedFriend = friends.find((f) => f.id === selectedId);
  const selectedSpends = spends.filter((s) => s.friend_id === selectedId);
  const openSpends = selectedSpends.filter((s) => !s.settled);
  const iPaid = openSpends
    .filter((s) => s.paid_by_me)
    .reduce((sum, s) => sum + Number(s.amount), 0);
  const friendPaid = openSpends
    .filter((s) => !s.paid_by_me)
    .reduce((sum, s) => sum + Number(s.amount), 0);
  const net = iPaid - friendPaid;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-400">Loading friends...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Friends &amp; Store Spends</h1>
          <p className="text-sm text-gray-500 mt-1">
            Record what you paid for a friend, and what they paid for you.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              resetFriendForm();
              setShowFriendForm(!showFriendForm);
            }}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            {showFriendForm ? "Cancel" : "+ Add friend"}
          </button>
          <button
            onClick={() => {
              resetSpendForm();
              setSpendFriendId(selectedId);
              setShowSpendForm(!showSpendForm);
            }}
            disabled={friends.length === 0}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {showSpendForm ? "Cancel" : "+ Store spend"}
          </button>
        </div>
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
      {showFriendForm && (
        <form
          onSubmit={handleAddFriend}
          className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="font-semibold">Add a friend</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Name
              </label>
              <input
                required
                type="text"
                value={friendName}
                onChange={(e) => setFriendName(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. Rahul"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                WhatsApp number
              </label>
              <input
                type="tel"
                value={friendPhone}
                onChange={(e) => setFriendPhone(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="9876543210"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email (optional)
              </label>
              <input
                type="email"
                value={friendEmail}
                onChange={(e) => setFriendEmail(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="friend@email.com"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save friend"}
          </button>
        </form>
      )}

      {showSpendForm && (
        <form
          onSubmit={handleSaveSpend}
          className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="font-semibold">
            {editingSpendId ? "Edit store spend" : "New store spend"}
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPaidByMe(true)}
              className={`flex-1 rounded-lg py-2.5 text-sm font-medium transition-colors ${
                paidByMe
                  ? "bg-indigo-100 text-indigo-700 border-2 border-indigo-300"
                  : "bg-gray-100 text-gray-500 border-2 border-transparent"
              }`}
            >
              I paid for them
            </button>
            <button
              type="button"
              onClick={() => setPaidByMe(false)}
              className={`flex-1 rounded-lg py-2.5 text-sm font-medium transition-colors ${
                !paidByMe
                  ? "bg-emerald-100 text-emerald-700 border-2 border-emerald-300"
                  : "bg-gray-100 text-gray-500 border-2 border-transparent"
              }`}
            >
              They paid for me
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Friend
              </label>
              <select
                required
                value={spendFriendId}
                onChange={(e) => setSpendFriendId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Select friend</option>
                {friends.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Store
              </label>
              <input
                required
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. Croma, Swiggy, DMart"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Amount (₹)
              </label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="0.00"
              />
              <Calculator value={amount} onChange={setAmount} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date
              </label>
              <input
                required
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Paid using
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.icon} {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                What was it for (optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. groceries, movie tickets"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Note (optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="Anything you want to remember"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : editingSpendId
                ? "Save changes"
                : "Save spend"}
          </button>
        </form>
      )}

      {friends.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm">
          <p className="font-medium text-gray-700">No friends added yet</p>
          <p className="text-sm text-gray-400 mt-1">
            Add a friend to start tracking store spends and sharing summaries.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold mb-3 px-1">Friends ({friends.length})</h2>
            <div className="space-y-1">
              {friends.map((friend) => {
                const balance = friendNet(spends, friend.id);
                return (
                  <button
                    key={friend.id}
                    onClick={() => setSelectedId(friend.id)}
                    className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors ${
                      friend.id === selectedId
                        ? "bg-indigo-50"
                        : "hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center">
                        {friend.name[0]?.toUpperCase() || "?"}
                      </span>
                      <span className="text-sm font-medium">{friend.name}</span>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        Math.abs(balance) < 0.01
                          ? "text-gray-400"
                          : balance > 0
                            ? "text-emerald-600"
                            : "text-red-500"
                      }`}
                    >
                      {Math.abs(balance) < 0.01
                        ? "Square"
                        : `${balance > 0 ? "+" : "-"}${money(Math.abs(balance))}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2 space-y-5">
            {selectedFriend && (
              <>
                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">
                        {selectedFriend.name}
                      </h2>
                      <p className="text-sm text-gray-500 mt-0.5">
                        {selectedFriend.phone ||
                          selectedFriend.email ||
                          "No contact details yet"}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => shareOnWhatsApp(selectedFriend)}
                        className="rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700"
                      >
                        Share on WhatsApp
                      </button>
                      <button
                        onClick={() => copySummary(selectedFriend)}
                        className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                      >
                        {copiedId === selectedFriend.id ? "Copied!" : "Copy text"}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 mt-5">
                    <div className="rounded-xl bg-indigo-50 p-3">
                      <p className="text-[11px] text-indigo-600">
                        You paid for them
                      </p>
                      <p className="text-base font-bold text-indigo-700 mt-1">
                        {money(iPaid)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3">
                      <p className="text-[11px] text-emerald-600">
                        They paid for you
                      </p>
                      <p className="text-base font-bold text-emerald-700 mt-1">
                        {money(friendPaid)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-[11px] text-gray-500">Net balance</p>
                      <p
                        className={`text-base font-bold mt-1 ${
                          Math.abs(net) < 0.01
                            ? "text-gray-500"
                            : net > 0
                              ? "text-emerald-600"
                              : "text-red-500"
                        }`}
                      >
                        {Math.abs(net) < 0.01
                          ? "Square"
                          : `${net > 0 ? "+" : "-"}${money(Math.abs(net))}`}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold">
                      Store spends with {selectedFriend.name}
                    </h3>
                    <span className="text-xs text-gray-400">
                      {selectedSpends.length} recorded
                    </span>
                  </div>
                  {selectedSpends.length === 0 ? (
                    <p className="text-sm text-gray-400">
                      No spends recorded with {selectedFriend.name} yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedSpends.map((spend) => (
                        <div
                          key={spend.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
                            spend.settled
                              ? "border-gray-100 bg-gray-50 opacity-70"
                              : "border-gray-100"
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium">
                                {spend.store_name || "Store"}
                              </p>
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
                              {shortDate(spend.date)}
                              {spend.description ? ` • ${spend.description}` : ""}
                              {spend.note ? ` • ${spend.note}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-bold">
                              {money(spend.amount)}
                            </span>
                            <button
                              onClick={() => startEditSpend(spend)}
                              className="text-xs text-gray-400 hover:text-indigo-500"
                            >
                              Edit
                            </button>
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
              </>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
