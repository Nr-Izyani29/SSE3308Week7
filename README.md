# Student Task Web App (SSE3308 Final Lab)

A task manager where students register, log in, and add, complete, edit and delete their own tasks.

## Tech stack

| Part | Tool |
|------|------|
| Frontend | React + Vite |
| Login | Firebase Authentication (email and password) |
| Database | Supabase (PostgreSQL) with Row Level Security |
| Backend API | Supabase Edge Function `task-api` |

## How it works

1. The user logs in with **Firebase**. Firebase gives the browser a login token.
2. **Reading tasks:** the browser reads the `tasks` table straight from Supabase. The token is sent with each request, and RLS only returns rows where `user_id` matches the logged-in user.
3. **Changing tasks** (create, toggle, delete): the browser calls the `task-api` Edge Function. The function checks the Firebase token, confirms the user owns the task, then writes to the database. The browser cannot write to the table directly.
4. **Real-time:** the dashboard listens for changes to the user's tasks and refreshes the list automatically.

## Project structure

```
src/
  firebase.js            Firebase config and auth
  supabase.js            Supabase client (sends the Firebase token)
  App.jsx                Shows Login or Dashboard depending on login state
  pages/Login.jsx        Login and register page
  pages/Dashboard.jsx    Task list, stats and progress bar
  supabase/schema.sql    Database table, RLS policy and permissions
supabase/functions/task-api/index.ts   Edge Function for all writes
```

---

## Quick start (run the existing app)

The Firebase and Supabase projects are already set up, and their public keys are in `src/firebase.js` and `src/supabase.js`. To run it:

**Requirements:** Node.js 20 or newer, and npm.

```bash
git clone <this-repo-url>
cd SSE3308Week7
npm install
npm run dev
```

Open http://localhost:5173, register an account and start adding tasks.

---

## Full setup (from a new Firebase and Supabase project)

Follow these steps only to run the app on your own accounts.

### 1. Firebase (login)

1. Go to https://console.firebase.google.com and create a project.
2. Open **Authentication → Sign-in method** and enable **Email/Password**.
3. Open **Project settings → General → Your apps**, add a **Web app**, and copy its config.
4. Paste the config into `src/firebase.js`.
5. Note your **Project ID** (for example `student-task-web-app`). You need it in steps 2 and 3.

### 2. Supabase (database)

1. Go to https://supabase.com and create a project.
2. Open **Authentication → Sign In / Providers → Third-party auth**, add **Firebase**, and enter your Firebase Project ID. This lets Supabase accept Firebase login tokens.
3. Open **SQL Editor**, paste the contents of `src/supabase/schema.sql` and click **Run**. This creates:
   - the `tasks` table
   - Row Level Security, so users can only read their own tasks
   - read-only access for the browser (only the Edge Function can write)
   - real-time updates for the table
4. If your Firebase Project ID is not `student-task-web-app`, replace it in `schema.sql` before running it.
5. Open **Project Settings → API** and copy the **Project URL** and **publishable (anon) key** into `src/supabase.js`.

### 3. Edge Function (backend API)

Install the Supabase CLI (https://supabase.com/docs/guides/cli), then:

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase functions deploy task-api --no-verify-jwt
```

- `<your-project-ref>` is the ID in your Supabase URL (`https://<project-ref>.supabase.co`).
- `--no-verify-jwt` is used because the function verifies the **Firebase** token itself using Google's public keys.
- If your Firebase Project ID is different, change `FIREBASE_PROJECT_ID` in `supabase/functions/task-api/index.ts` before deploying.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to the function automatically by Supabase. Nothing to set.

### 4. Run locally

```bash
npm install
npm run dev
```

---

## Deployment (putting the frontend online)

The frontend is a static site. Build it with:

```bash
npm run build
```

This creates a `dist/` folder that you can host on any static host. Two options:

**Option A: Vercel**
1. Push the repo to GitHub.
2. On https://vercel.com, click **Add New → Project** and import the repo.
3. Vercel detects Vite automatically (build command `npm run build`, output folder `dist`). Click **Deploy**.

**Option B: Netlify**
1. On https://app.netlify.com, click **Add new site → Import an existing project** and pick the repo.
2. Set build command to `npm run build` and publish directory to `dist`. Click **Deploy**.

**After deploying**, add the live domain (for example `my-app.vercel.app`) in Firebase under **Authentication → Settings → Authorized domains**. Otherwise login will be blocked on the live site.

The database and Edge Function are already hosted on Supabase, so only the frontend needs deploying.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| "Email/Password sign-in is not enabled" | Enable it in Firebase → Authentication → Sign-in method. |
| "Unable to load tasks" | Check Third-party auth (Firebase) is added in Supabase and the Project ID in `schema.sql` is correct. |
| "Please login first." when adding a task | The Edge Function could not verify the token. Check `FIREBASE_PROJECT_ID` in `index.ts` and redeploy. |
| Login fails on the live site only | Add the site's domain to Firebase **Authorized domains**. |
