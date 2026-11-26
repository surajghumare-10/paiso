"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import {
  AccountBalances,
  EMPTY_ACCOUNTS,
  PAYMENT_METHODS,
  money,
} from "@/lib/ledger";

const FIELDS = [
  {
    key: "credit_card_bill",
    label: "Credit card bill",
    icon: "🧾",
    hint: "Amount you still have to pay",
    tone: "bg-red-50 text-red-600",
  },
  {
    key: "sbi",
    label: "SBI",
    icon: "🏦",
    hint: "Bank balance",
    tone: "bg-blue-50 text-blue-600",
  },
  {
    key: "airtel",
    label: "Airtel",
    icon: "📱",
    hint: "Wallet / payment balance",
    tone: "bg-purple-50 text-purple-600",
  },
  {
    key: "slice_savings",
    label: "Slice savings",
    icon: "💳",
    hint: "Money kept aside",
    tone: "bg-emerald-50 text-emerald-600",
  },
  {
    key: "cash",
    label: "Cash left",
    icon: "💵",
    hint: "Notes and coins in hand",
    tone: "bg-amber-50 text-amber-600",
  },
] as const;

type FieldKey = (typeof FIELDS)[number]["key"];

export default function AccountsPage() {
  const supabase = createClient();
  const [accounts, setAccounts] = useState<AccountBalances | null>(null);
  const [values, setValues] = useState<Record<FieldKey, string>>({
    credit_card_bill: "0",
    sbi: "0",
    airtel: "0",
    slice_savings: "0",
    cash: "0",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error: fetchError } = await supabase
      .from("account_balances")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchError) {
      setSetupNeeded(true);
      setLoading(false);
      return;
    }

    const current = { ...EMPTY_ACCOUNTS, ...(data || {}) } as AccountBalances;
    setAccounts(current);
    setValues({
      credit_card_bill: String(current.credit_card_bill),
      sbi: String(current.sbi),
      airtel: String(current.airtel),
      slice_savings: String(current.slice_savings),
      cash: String(current.cash),
    });
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    queueMicrotask(() => {
      load();
    });
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const parsed = {} as Record<FieldKey, number>;
    for (const field of FIELDS) {
      const value = parseFloat(values[field.key]);
      if (isNaN(value) || value < 0) {
        setError(`${field.label} must be zero or more`);
        setSaving(false);
        return;
      }
      parsed[field.key] = value;
    }

    const { error: upsertError } = await supabase
      .from("account_balances")
      .upsert({
        user_id: user.id,
        ...parsed,
        updated_at: new Date().toISOString(),
      });

    if (upsertError) {
      setError(upsertError.message);
    } else {
      setMessage("Balances saved");
      await load();
    }
    setSaving(false);
  }

  const available = accounts
    ? Number(accounts.sbi) +
      Number(accounts.airtel) +
      Number(accounts.slice_savings) +
      Number(accounts.cash) -
      Number(accounts.credit_card_bill)
    : 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-400">Loading accounts...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My Money</h1>
          <p className="text-sm text-gray-500 mt-1">
            Keep track of your bills, balances, and cash in one place.
          </p>
        </div>
        <Link
          href="/spends"
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          View store spends →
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

      <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-800 p-6 text-white shadow-sm">
        <p className="text-sm text-indigo-100">Available after bills</p>
        <p className="text-3xl font-bold mt-1">{money(available)}</p>
        <p className="text-xs text-indigo-100 mt-2">
          SBI + Airtel + Slice savings + Cash − Credit card bill
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {FIELDS.map((field) => (
          <div
            key={field.key}
            className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg ${field.tone}`}
            >
              {field.icon}
            </div>
            <p className="text-xs text-gray-500 mt-3">{field.label}</p>
            <p className="text-lg font-bold mt-0.5">
              {money(accounts?.[field.key] || 0)}
            </p>
            <p className="text-[11px] text-gray-400 mt-1">{field.hint}</p>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Update balances</h2>
          {accounts?.updated_at && (
            <span className="text-xs text-gray-400">
              Last updated{" "}
              {new Date(accounts.updated_at).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </span>
          )}
        </div>
        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
            {message}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FIELDS.map((field) => (
            <div key={field.key}>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {field.icon} {field.label} (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={values[field.key]}
                onChange={(e) =>
                  setValues({ ...values, [field.key]: e.target.value })
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="0.00"
              />
            </div>
          ))}
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save balances"}
        </button>
      </form>

      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold mb-3">Payment methods</h2>
        <div className="flex flex-wrap gap-2">
          {PAYMENT_METHODS.map((method) => (
            <span
              key={method.value}
              className="rounded-full bg-gray-100 px-3 py-1.5 text-xs text-gray-600"
            >
              {method.icon} {method.label}
            </span>
          ))}
        </div>
        <p className="text-xs text-gray-400 mt-3">
          Pick one of these when you record a store spend on the Friends page.
        </p>
      </div>
    </div>
  );
}
