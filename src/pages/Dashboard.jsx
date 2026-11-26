import { useEffect, useState, useCallback } from "react";
import { signOut } from "firebase/auth";
import { auth } from "../firebase";
import { supabase } from "../supabase";

// Send a request to the task-api Edge Function (all WRITES go through here)
async function callTaskApi(body) {
  const { data, error } = await supabase.functions.invoke("task-api", { body });
  if (error) {
    let message = "Something went wrong.";
    try {
      const details = await error.context.json();
      if (details?.error) message = details.error;
    } catch {
      // keep the default message
    }
    throw new Error(message);
  }
  return data;
}

export default function Dashboard({ user }) {
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const name = user.email.split("@")[0];
  const completedCount = tasks.filter((t) => t.completed).length;
  const pendingCount = tasks.length - completedCount;

  // READ: load only this user's tasks (RLS on Supabase also enforces this)
  const loadTasks = useCallback(async () => {
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.uid)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Load tasks error:", error);
      setMessage({ type: "error", text: "Unable to load tasks." });
    } else {
      setTasks(data);
    }
    setLoading(false);
  }, [user.uid]);

  // REAL-TIME: reload the list whenever this user's tasks change
  useEffect(() => {
    loadTasks();
    const channel = supabase
      .channel(`tasks-${user.uid}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "tasks", filter: `user_id=eq.${user.uid}` },
        () => loadTasks())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user.uid, loadTasks]);

  // Helper: run an action, show success/error, refresh the list
  const run = async (action, successText) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      if (successText) setMessage({ type: "success", text: successText });
      await loadTasks();
    } catch (err) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const addTask = (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setMessage({ type: "error", text: "Please enter a task title." });
      return;
    }
    run(async () => {
      await callTaskApi({ action: "create", title });
      setTitle("");
    }, "Task created successfully!");
  };

  const toggleTask = (taskId) => run(() => callTaskApi({ action: "toggle", taskId }));

  const deleteTask = (taskId) => {
    if (!window.confirm("Delete this task?")) return;
    run(() => callTaskApi({ action: "delete", taskId }), "Task deleted successfully!");
  };

  return (
    <div className="layout">
      {/* Mobile top bar */}
      <header className="topbar">
        <div className="brand"><span className="brand-icon">✓</span> Task Web App</div>
        <button onClick={() => signOut(auth)}>Logout</button>
      </header>

      {/* Tablet / desktop sidebar */}
      <aside className="sidebar">
        <div className="brand"><span className="brand-icon">✓</span> Task Web App</div>
        <button className="nav-item active">🏠 Dashboard</button>
        <button className="nav-item" onClick={() => signOut(auth)}>↪ Logout</button>
        <div className="sidebar-footer">Signed in as<br />{user.email}</div>
      </aside>

      <main className="main">
        <div className="greeting">
          <h1>Hi, {name} 👋</h1>
          <p>Manage, track and complete your tasks.</p>
        </div>

        <section className="stats">
          <div className="stat total">
            <span className="stat-icon">📋</span>
            <div><strong>{tasks.length}</strong><small>Total tasks</small></div>
          </div>
          <div className="stat done">
            <span className="stat-icon">✔</span>
            <div><strong>{completedCount}</strong><small>Completed</small></div>
          </div>
          <div className="stat pending">
            <span className="stat-icon">⏳</span>
            <div><strong>{pendingCount}</strong><small>Pending</small></div>
          </div>
        </section>

        <section className="card">
          <h2>My Tasks</h2>

          {message && <div className={`alert ${message.type}`}>{message.text}</div>}

          <form className="add-form" onSubmit={addTask}>
            <input value={title} onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter a new task..." maxLength={100} />
            <button disabled={busy}>+ Add Task</button>
          </form>

          {loading ? (
            <p className="empty">Loading tasks...</p>
          ) : tasks.length === 0 ? (
            <p className="empty">No tasks yet. Add your first task above!</p>
          ) : (
            <ul className="task-list">
              {tasks.map((task) => (
                <li key={task.id} className={`task ${task.completed ? "completed" : ""}`}>
                  <input type="checkbox" checked={task.completed} disabled={busy}
                    onChange={() => toggleTask(task.id)}
                    aria-label={`Mark "${task.title}" as ${task.completed ? "pending" : "completed"}`} />
                  <span className="task-title">{task.title}</span>
                  <span className={`badge ${task.completed ? "done" : "pending"}`}>
                    {task.completed ? "Completed" : "Pending"}
                  </span>
                  <button className="icon-btn" disabled={busy}
                    onClick={() => deleteTask(task.id)} aria-label="Delete task">🗑️</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}