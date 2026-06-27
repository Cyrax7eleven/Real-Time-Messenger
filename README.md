# Real-Time Chat with React + Supabase

This project is a simple real-time chat app built with React and Supabase Realtime.
It uses Supabase websockets under the hood so you and your friend can chat instantly in the same room.

## Setup

1. Create a Supabase project at https://app.supabase.com.
2. In the SQL editor, create a `messages` table:

```sql
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  content text not null,
  created_at timestamptz not null default now()
);
```

3. In the table settings, disable Row Level Security for `messages` so public users can read/write the table. For a simple local demo, this is easiest.

4. Copy your Supabase project URL and anonymous public key.
5. Create a `.env` file in the project root using `.env.example`.

## Run the app

```bash
npm install
npm run dev
```

Open the local URL shown by Vite.

## Bangla setup steps

1. Supabase এ লগইন করো বা সাইন আপ করো।
2. নতুন প্রজেক্ট তৈরি করো।
3. Supabase ড্যাশবোর্ডে `Settings > API` এ গিয়ে:
   - `Project URL` কপি করো
   - `anon public key` কপি করো
4. `.env` ফাইলে নিচের মতো লিখো:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

5. Supabase SQL Editor এ নিচের কোড রান করো:

```sql
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  content text not null,
  created_at timestamptz not null default now()
);
```

6. `messages` টেবিলের `Row Level Security` অস্থায়ীভাবে বন্ধ করলে সহজ হবে।

7. তোমার প্রোজেক্টে চালাও:

```bash
npm run dev
```

## Notes

- Both you and your friend should use the same Supabase project and table.
- The app listens to Supabase Realtime changes and updates messages instantly.
- The component uses a websocket subscription via Supabase channels.
