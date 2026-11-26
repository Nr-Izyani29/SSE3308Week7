const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();
const REGION = "asia-southeast1";

// Helper: make sure the caller is logged in, and return their verified UID
function requireAuth(request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Please login first.");
  }
  return request.auth.uid;
}

// Helper: load a task and make sure it belongs to this user
async function getOwnedTask(taskId, uid) {
  if (typeof taskId !== "string" || !taskId.trim()) {
    throw new HttpsError("invalid-argument", "Invalid task ID.");
  }
  const ref = db.collection("tasks").doc(taskId);
  const doc = await ref.get();
  if (!doc.exists || doc.data().uid !== uid) {
    throw new HttpsError("not-found", "Task not found.");
  }
  return { ref, doc };
}

// CREATE TASK
exports.createTask = onCall({ region: REGION }, async (request) => {
  const uid = requireAuth(request);
  const title = request.data.title;

  if (typeof title !== "string" || !title.trim() || title.trim().length > 100) {
    throw new HttpsError("invalid-argument", "Task title must contain 1-100 characters.");
  }

  const doc = await db.collection("tasks").add({
    uid,
    title: title.trim(),
    completed: false,
    createdAt: FieldValue.serverTimestamp()
  });

  return { success: true, message: "Task created successfully!", taskId: doc.id };
});

// TOGGLE TASK STATUS
exports.toggleTask = onCall({ region: REGION }, async (request) => {
  const uid = requireAuth(request);
  const { ref, doc } = await getOwnedTask(request.data.taskId, uid);

  const newStatus = !doc.data().completed;
  await ref.update({ completed: newStatus });

  return { success: true, completed: newStatus };
});

// DELETE TASK
exports.deleteTask = onCall({ region: REGION }, async (request) => {
  const uid = requireAuth(request);
  const { ref } = await getOwnedTask(request.data.taskId, uid);

  await ref.delete();

  return { success: true, message: "Task deleted successfully!" };
});