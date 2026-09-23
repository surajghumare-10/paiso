import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="text-center">
        <h1 className="text-5xl font-bold text-indigo-600 mb-4">PAISO</h1>
        <p className="text-xl text-gray-600 mb-8">
          Split expenses, not friendships
        </p>
        <p className="text-gray-500 max-w-md mx-auto mb-8">
          Track shared expenses with friends, roommates, and groups.
          Know who owes what, settle up easily.
        </p>
        <div className="flex gap-4 justify-center">
          <Link
            href="/login"
            className="rounded-lg bg-indigo-600 px-6 py-3 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="rounded-lg border border-gray-300 px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Sign up
          </Link>
        </div>
      </div>
    </div>
  );
}
