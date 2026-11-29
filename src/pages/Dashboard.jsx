import { useEffect, useState, useCallback, useRef } from "react";
import { signOut } from "firebase/auth";
import { auth } from "../firebase";
import { supabase } from "../supabase";

const PRIORITY_LABELS = { low: "Low", medium: "Med", high: "High" };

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

function greetingFor(hour) {
  if (hour < 5) return "still up";
  if (hour < 12) return "good morning";
  if (hour < 18) return "good afternoon";
  return "good evening";
}

// Today as "YYYY-MM-DD" in the user's own time zone
function todayISO() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// A date shown like "29 Nov"
function shortDate(date) {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// Label + colour for a task's due date
function dueInfo(task, today) {
  if (!task.due_date) return null;
  const [y, m, d] = task.due_date.split("-").map(Number);
  const label = shortDate(new Date(y, m - 1, d));
  if (task.completed) return { status: "done", text: `due ${label}` };
  if (task.due_date < today) return { status: "overdue", text: `overdue · ${label}` };
  if (task.due_date === today) return { status: "today", text: "due today" };
  return { status: "upcoming", text: `due ${label}` };
}

export default function Dashboard({ user }) {
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("medium");
  const [dueDate, setDueDate] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editPriority, setEditPriority] = useState("medium");
  const [editDueDate, setEditDueDate] = useState("");
  const [toasts, setToasts] = useState([]);
  const [bursts, setBursts] = useState([]);
  const idRef = useRef(0);

  const name = user.email.split("@")[0];
  const greeting = greetingFor(new Date().getHours());
  const today = todayISO();
  const doneCount = tasks.filter((t) => t.completed).length;
  const todoCount = tasks.length - doneCount;
  const overdueCount = tasks.filter((t) => !t.completed && t.due_date && t.due_date < today).length;
  const percent = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
  const allClear = tasks.length > 0 && doneCount === tasks.length;
  const visibleTasks = tasks.filter((t) =>
    filter === "all" ? true : filter === "done" ? t.completed : !t.completed
  );

  // Sticker pop-up messages
  const showToast = (text, type = "success") => {
    const id = ++idRef.current;
    setToasts((list) => [...list, { id, text, type }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 2800);
  };

  // Sparkle burst at a screen position
  const celebrate = (x, y) => {
    const id = ++idRef.current;
    setBursts((list) => [...list, { id, x, y }]);
    setTimeout(() => setBursts((list) => list.filter((b) => b.id !== id)), 900);
  };

  // READ: load only this user's tasks (RLS on Supabase also enforces this)
  const loadTasks = useCallback(async () => {
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.uid)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Load tasks error:", error);
      setLoadError(true);
    } else {
      setTasks(data);
      setLoadError(false);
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

  // Helper: run an action, show a toast, refresh the list
  const run = async (action, successText) => {
    setBusy(true);
    try {
      const result = await action();
      if (successText) showToast(successText);
      await loadTasks();
      return result;
    } catch (err) {
      showToast(err.message, "error");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const addTask = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast("Type a task first!", "error");
      return;
    }
    const result = await run(
      () => callTaskApi({ action: "create", title, priority, dueDate: dueDate || null }),
      "Task added ✦"
    );
    if (result) {
      setTitle("");
      setPriority("medium");
      setDueDate("");
    }
  };

  const toggleTask = async (task, e) => {
    const box = e.target.getBoundingClientRect();
    const result = await run(() => callTaskApi({ action: "toggle", taskId: task.id }));
    if (result?.completed) {
      celebrate(box.left + box.width / 2, box.top + box.height / 2);
      showToast("Nice! Task done ✦");
    }
  };

  const startEdit = (task) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditPriority(task.priority || "medium");
    setEditDueDate(task.due_date || "");
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    if (!editTitle.trim()) {
      showToast("Title can't be empty.", "error");
      return;
    }
    const result = await run(
      () => callTaskApi({
        action: "edit",
        taskId: editingId,
        title: editTitle,
        priority: editPriority,
        dueDate: editDueDate || null,
      }),
      "Task updated ✎"
    );
    if (result) setEditingId(null);
  };

  const deleteTask = (task) => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    run(() => callTaskApi({ action: "delete", taskId: task.id }), "Task deleted");
  };

  const filters = [
    ["all", "All", tasks.length],
    ["todo", "Todo", todoCount],
    ["done", "Done", doneCount],
  ];

  return (
    <div className="layout">
      {/* Mobile top bar */}
      <header className="topbar">
        <div className="brand"><span className="brand-icon">✓</span> Task Web Tracker</div>
        <button onClick={() => signOut(auth)}>Logout</button>
      </header>

      {/* Tablet / desktop sidebar */}
      <aside className="sidebar">
        <div className="brand"><span className="brand-icon">✓</span> Task Web Tracker</div>
        <button className="nav-item active">Dashboard</button>
        <button className="nav-item" onClick={() => signOut(auth)}>Log out</button>
        <div className="sidebar-footer">Signed in as<br />{user.email}</div>
      </aside>

      <main className="main">
        <div className="greeting">
          <h1>{greeting}, {name}</h1>
          <p>manage, track and complete your tasks</p>
          {overdueCount > 0 && <span className="overdue-sticker">{overdueCount} overdue!</span>}
        </div>

        <section className="stats">
          <div className="stat total">
            <span className="stat-icon">📋</span>
            <div><strong>{tasks.length}</strong><small>Total tasks</small></div>
          </div>
          <div className="stat done">
            <span className="stat-icon">✔</span>
            <div><strong>{doneCount}</strong><small>Completed</small></div>
          </div>
          <div className="stat pending">
            <span className="stat-icon">⏳</span>
            <div><strong>{todoCount}</strong><small>Pending</small></div>
          </div>
        </section>

        {/* Progress halo */}
        <section className="progress">
          <div className="progress-head">
            <span>HALO CHARGE</span>
            <strong>{percent}%</strong>
          </div>
          <div className="progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-fill" style={{ width: `${percent}%` }} />
          </div>
          {allClear && <div className="all-clear">ALL CLEAR ✦ halo fully charged</div>}
        </section>

        <section className="card">
          <h2>My Tasks</h2>

          <form className="add-form" onSubmit={addTask}>
            <input value={title} onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter a new task..." maxLength={100} aria-label="New task title" />
            <select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority">
              <option value="low">Low</option>
              <option value="medium">Med</option>
              <option value="high">High</option>
            </select>
            <input type="date" value={dueDate} min={today} onChange={(e) => setDueDate(e.target.value)}
              aria-label="Due date (optional)" title="Due date (optional)" />
            <button disabled={busy}>+ Add Task</button>
          </form>

          <div className="filters" role="tablist">
            {filters.map(([key, label, count]) => (
              <button key={key} role="tab" aria-selected={filter === key}
                className={`filter ${filter === key ? "active" : ""}`} onClick={() => setFilter(key)}>
                {label} <span>{count}</span>
              </button>
            ))}
          </div>

          {loading ? (
            <p className="empty">Loading tasks...</p>
          ) : loadError ? (
            <p className="empty">Unable to load tasks. Check the Console (F12).</p>
          ) : visibleTasks.length === 0 ? (
            <p className="empty">
              {tasks.length === 0 ? "No tasks yet. Add your first task above!" : "Nothing here."}
            </p>
          ) : (
            <ul className="task-list">
              {visibleTasks.map((task, i) => {
                const due = dueInfo(task, today);
                return (
                  <li key={task.id} className={`task ${task.completed ? "completed" : ""}`}
                    style={{ animationDelay: `${i * 40}ms` }}>
                    {editingId === task.id ? (
                      <form className="edit-form" onSubmit={saveEdit}>
                        <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)}
                          maxLength={100} autoFocus aria-label="Edit task title"
                          onKeyDown={(e) => e.key === "Escape" && setEditingId(null)} />
                        <select value={editPriority} onChange={(e) => setEditPriority(e.target.value)} aria-label="Priority">
                          <option value="low">Low</option>
                          <option value="medium">Med</option>
                          <option value="high">High</option>
                        </select>
                        <input type="date" value={editDueDate} onChange={(e) => setEditDueDate(e.target.value)}
                          aria-label="Due date (optional)" title="Due date (clear it to remove)" />
                        <button type="submit" disabled={busy}>Save</button>
                        <button type="button" className="ghost" onClick={() => setEditingId(null)}>Cancel</button>
                      </form>
                    ) : (
                      <>
                        <input type="checkbox" checked={task.completed} disabled={busy}
                          onChange={(e) => toggleTask(task, e)}
                          aria-label={`Mark "${task.title}" as ${task.completed ? "pending" : "completed"}`} />
                        <div className="task-main">
                          <span className="task-title">{task.title}</span>
                          <span className="task-meta">
                            <span>added {shortDate(new Date(task.created_at))}</span>
                            {due && <span className={`due ${due.status}`}>{due.text}</span>}
                          </span>
                        </div>
                        <span className={`chip ${task.priority || "medium"}`}>
                          {PRIORITY_LABELS[task.priority] || "Med"}
                        </span>
                        <span className={`badge ${task.completed ? "done" : "pending"}`}>
                          {task.completed ? "Completed" : "Pending"}
                        </span>
                        <button className="icon-btn edit" disabled={busy}
                          onClick={() => startEdit(task)} aria-label="Edit task">✎</button>
                        <button className="icon-btn" disabled={busy}
                          onClick={() => deleteTask(task)} aria-label="Delete task">🗑️</button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      {/* Sparkle bursts */}
      {bursts.map((b) => (
        <div key={b.id} className="burst" style={{ left: b.x, top: b.y }} aria-hidden="true">
          {Array.from({ length: 12 }).map((_, i) => (
            <span key={i} style={{ "--angle": `${i * 30}deg` }} />
          ))}
        </div>
      ))}

      {/* Sticker toasts */}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>{t.text}</div>
        ))}
      </div>
    </div>
  );
}