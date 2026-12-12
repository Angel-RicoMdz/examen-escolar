
//const SUPABASE_URL = "PEGA_AQUI_TU_PROJECT_URL";
//const SUPABASE_KEY = "PEGA_AQUI_TU_PUBLISHABLE_KEY";

const SUPABASE_URL = "https://ppcuozicyirupdxumduj.supabase.co";
const SUPABASE_KEY = "sb_publishable_dwiQrosGYzAUk2C8EntOJg_w2G3K9Ht";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const $ = id => document.getElementById(id);

let currentUser = null;
let examStarted = false;
let warningOpen = false;
let currentWarnings = 0;

function show(id) {
  $(id).classList.remove("hidden");
}

function hide(id) {
  $(id).classList.add("hidden");
}

function message(text) {
  $("message").textContent = text;
}

async function login() {
  const { data, error } = await db.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value
  });

  if (error) return message(error.message);

  currentUser = data.user;
  await loadDashboard();
}

async function register() {
  const { error } = await db.auth.signUp({
    email: $("email").value.trim(),
    password: $("password").value
  });

  if (error) return message(error.message);

  message("Cuenta creada. Revisa tu correo si se solicita confirmación.");
}

async function loadDashboard() {
  const { data: profile, error } = await db
    .from("profiles")
    .select("role")
    .eq("id", currentUser.id)
    .single();

  if (error) return message(error.message);

  hide("login");
  show("logout");

  if (profile.role === "teacher") {
    show("admin");
    hide("student");
    await loadStudents();
  } else {
    show("student");
    hide("admin");
    await loadStudentStatus();
  }
}

async function loadStudentStatus() {
  const { data, error } = await db
    .from("exam_status")
    .select("*")
    .eq("user_id", currentUser.id)
    .single();

  if (error) return $("studentStatus").textContent = error.message;

  currentWarnings = data.warnings;

  if (data.blocked) {
    blockStudent();
  } else {
    $("studentStatus").textContent =
      "Bienvenido. Advertencias: " + data.warnings + " / 2";
  }
}

function blockStudent() {
  examStarted = false;
  hide("startExam");
  hide("examArea");
  $("studentStatus").textContent =
    "EXAMEN BLOQUEADO. Contacta a tu profesor.";
}

$("startExam").onclick = async () => {
  await loadStudentStatus();

  if (currentWarnings >= 2) return;

  examStarted = true;
  show("examArea");

  try {
    await document.documentElement.requestFullscreen();
  } catch (e) {
    // La pantalla completa puede no estar disponible.
  }
};

async function registerWarning() {
  if (!examStarted || warningOpen) return;

  warningOpen = true;
  examStarted = false;

  const { data, error } = await db.rpc("register_warning");

  if (error) {
    $("studentStatus").textContent =
      "No se pudo verificar el examen. Contacta al profesor.";
    hide("examArea");
    return;
  }

  if (data === -1 || data >= 2) {
    blockStudent();
    return;
  }

  currentWarnings = data;
  $("warningCount").textContent =
    "Advertencias: " + data + " / 2";

  $("warning").classList.remove("hidden");
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    registerWarning();
  }
});

$("returnExam").onclick = async () => {
  await loadStudentStatus();

  if (currentWarnings >= 2) return;

  warningOpen = false;
  $("warning").classList.add("hidden");
  examStarted = true;

  try {
    await document.documentElement.requestFullscreen();
  } catch (e) {}
};

async function loadStudents() {
  const { data, error } = await db
    .from("profiles")
    .select("id,email")
    .order("created_at");

  if (error) {
    $("studentsList").textContent = error.message;
    return;
  }

  const { data: statuses, error: statusError } = await db
    .from("exam_status")
    .select("user_id,warnings,blocked");

  if (statusError) {
    $("studentsList").textContent = statusError.message;
    return;
  }

  $("studentsList").replaceChildren();

  data.forEach(user => {
    if (user.id === currentUser.id) return;

    const status = statuses.find(s => s.user_id === user.id);
    if (!status) return;

    const row = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = user.email || "Alumno";

    const details = document.createElement("p");
    details.textContent =
      "Advertencias: " + status.warnings +
      " | " + (status.blocked ? "BLOQUEADO" : "ACTIVO");

    row.append(name, details);

    if (status.blocked) {
      const button = document.createElement("button");
      button.textContent = "Desbloquear alumno";
      button.onclick = () => unblock(user.id);
      row.append(button);
    }

    $("studentsList").append(row);
  });
}

async function unblock(userId) {
  const { error } = await db.rpc("admin_unblock", {
    target_user: userId
  });

  if (error) return alert(error.message);

  alert("Alumno desbloqueado.");
  await loadStudents();
}

$("unblockAll").onclick = async () => {
  if (!confirm("¿Desbloquear a todos los alumnos?")) return;

  const { error } = await db.rpc("admin_unblock", {
    target_user: null
  });

  if (error) return alert(error.message);

  alert("Todos los alumnos han sido desbloqueados.");
  await loadStudents();
};

$("refresh").onclick = loadStudents;

$("loginBtn").onclick = login;
$("register").onclick = register;

$("logout").onclick = async () => {
  await db.auth.signOut();
  location.reload();
};

async function init() {
  const { data } = await db.auth.getSession();

  if (data.session) {
    currentUser = data.session.user;
    await loadDashboard();
  }
}

init();
