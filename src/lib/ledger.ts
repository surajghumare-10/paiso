export interface Friend {
  id: string;
  user_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  created_at: string;
}

export interface StoreSpend {
  id: string;
  user_id: string;
  friend_id: string | null;
  store_name: string;
  description: string;
  amount: number;
  date: string;
  paid_by_me: boolean;
  payment_method: string;
  note: string | null;
  settled: boolean;
  created_at: string;
}

export interface AccountBalances {
  user_id: string;
  credit_card_bill: number;
  sbi: number;
  airtel: number;
  slice_savings: number;
  cash: number;
  updated_at: string;
}

export const PAYMENT_METHODS = [
  { value: "cash", label: "Cash", icon: "💵" },
  { value: "sbi", label: "SBI", icon: "🏦" },
  { value: "airtel", label: "Airtel", icon: "📱" },
  { value: "slice", label: "Slice", icon: "💳" },
  { value: "credit_card", label: "Credit card", icon: "🧾" },
  { value: "upi", label: "UPI", icon: "⚡" },
  { value: "other", label: "Other", icon: "📌" },
] as const;

export const EMPTY_ACCOUNTS = {
  credit_card_bill: 0,
  sbi: 0,
  airtel: 0,
  slice_savings: 0,
  cash: 0,
};

export function money(value: number | string): string {
  return `₹${Number(value || 0).toFixed(2)}`;
}

export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export function friendNet(spends: StoreSpend[], friendId: string): number {
  return spends
    .filter((s) => s.friend_id === friendId && !s.settled)
    .reduce(
      (sum, s) => sum + (s.paid_by_me ? Number(s.amount) : -Number(s.amount)),
      0
    );
}

export function normalizePhone(phone: string | null): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  return digits;
}

export function buildShareMessage(name: string, spends: StoreSpend[]): string {
  const open = spends.filter((s) => !s.settled);
  const mine = open.filter((s) => s.paid_by_me);
  const theirs = open.filter((s) => !s.paid_by_me);
  const sum = (items: StoreSpend[]) =>
    items.reduce((total, s) => total + Number(s.amount), 0);
  const iPaid = sum(mine);
  const friendPaid = sum(theirs);
  const net = iPaid - friendPaid;
  const lines = (items: StoreSpend[]) =>
    items.length
      ? items
          .map(
            (s) =>
              `• ${s.store_name || "Store"}${s.description ? ` (${s.description})` : ""} — ${money(s.amount)} on ${shortDate(s.date)}`
          )
          .join("\n")
      : "• Nothing yet";

  const balance =
    Math.abs(net) < 0.01
      ? "We're square ✅"
      : net > 0
        ? `You owe me ${money(net)}`
        : `I owe you ${money(Math.abs(net))}`;

  return [
    `Hey ${name}! 👋`,
    "",
    "Here's our spending summary from PAISO:",
    "",
    `I paid on your behalf: ${money(iPaid)}`,
    lines(mine),
    "",
    `You paid for me: ${money(friendPaid)}`,
    lines(theirs),
    "",
    `👉 ${balance}`,
    "",
    "Settled spends are not included.",
  ].join("\n");
}

export function buildWhatsAppUrl(phone: string | null, message: string): string {
  const text = encodeURIComponent(message);
  const number = normalizePhone(phone);
  return number
    ? `https://wa.me/${number}?text=${text}`
    : `https://api.whatsapp.com/send?text=${text}`;
}
