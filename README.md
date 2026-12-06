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

## Running it locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the URL shown in the terminal (usually http://localhost:5173), register an account and start adding tasks.

The Firebase and Supabase projects are already set up and their public keys are in `src/firebase.js` and `src/supabase.js`, so no extra configuration is needed.

## Setting it up from scratch (optional)

1. **Firebase:** create a project and enable *Email/Password* sign-in. Copy the web config into `src/firebase.js`.
2. **Supabase:** create a project, then:
   - Run `src/supabase/schema.sql` in the SQL Editor.
   - Under *Authentication → Third-party auth*, add Firebase with your project ID.
   - Deploy the function: `supabase functions deploy task-api`
   - Put the Supabase URL and publishable key in `src/supabase.js`.
3. If your Firebase project ID is not `student-task-web-app`, change it in `schema.sql` and in `task-api/index.ts`.
