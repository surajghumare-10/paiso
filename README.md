# PAISO - Expense Splitting App

Split expenses easily with friends and groups. Built with Next.js (App Router) and Supabase.

## Features

- Email/password authentication
- Create groups and invite members by email
- Add expenses with equal or exact-amount splits
- Automatic balance calculation with simplified debt resolution
- Mark debts as settled with full settlement history
- Record store spends with friends and see who paid for whom
- Share a per-friend summary on WhatsApp (or copy the text)
- Track credit card bill, SBI, Airtel, Slice savings, and cash left
- Responsive, mobile-friendly UI

## Setup

### 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a new project
2. Note your **Project URL** and **Anon Key** from Settings > API

### 2. Run the database migration

1. In the Supabase dashboard, go to **SQL Editor**
2. Open the file `supabase/migrations/001_init.sql` from this repo
3. Copy and paste the entire SQL into the editor and click **Run**
4. This creates all tables, RLS policies, triggers, and helper functions

If you are updating an existing PAISO database with saved data, also run
`supabase/migrations/006_add_friends_spends_accounts.sql`. It only creates new
tables, indexes, and policies — it does not modify or delete existing rows.

### 3. Configure environment variables

```bash
cp .env.local.example .env.local
```

Edit `.env.local` with your Supabase credentials:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### 4. Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### 5. Deploy to Vercel

1. Push to GitHub
2. Import the repo on [vercel.com](https://vercel.com)
3. Add the same environment variables in Vercel project settings
4. Deploy

## Tech Stack

- **Frontend:** Next.js 14+, React, TypeScript, Tailwind CSS
- **Backend:** Supabase (PostgreSQL, Auth, Row Level Security)
- **Auth:** Email/password with Supabase Auth
- **Database:** PostgreSQL with RLS policies on every table

## Project Structure

```
src/
├── app/
│   ├── auth/callback/     # OAuth callback handler
│   ├── login/             # Login page
│   ├── signup/            # Signup page
│   ├── (protected)/       # Auth-required pages
│   │   ├── dashboard/     # Personal dashboard
│   │   ├── groups/        # Group list
│   │   ├── groups/[id]/   # Group detail, expenses, balances
│   │   ├── friends/       # Friends, store spends, WhatsApp sharing
│   │   ├── spends/        # Store spend history
│   │   ├── accounts/      # Bills and balances
│   │   └── profile/       # Edit profile
│   ├── layout.tsx         # Root layout
│   └── page.tsx           # Landing page
├── components/
│   └── Navbar.tsx         # Navigation bar
├── lib/
│   └── supabase/
│       ├── client.ts      # Browser client
│       ├── server.ts      # Server client (cookies)
│       └── middleware.ts  # Session refresh middleware
└── middleware.ts           # Next.js middleware

supabase/
└── migrations/
    ├── 001_init.sql       # Full database schema + RLS
    └── 006_add_friends_spends_accounts.sql  # Additive update for existing data
```
