import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const STORAGE_KEY = "micarrera-progress-v1";
const USER_STORAGE_PREFIX = `${STORAGE_KEY}:`;
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const database = getFirestore(firebaseApp);
const loginScreen = document.querySelector("#login-screen");
const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const loginButton = loginForm.querySelector("button[type='submit']");
const appShell = document.querySelector("#app-shell");
const logoutButton = document.querySelector("#logout-button");

const curriculum = [
  {
    year: "1.º Año",
    courses: [
      [1, "Análisis Matemático I"],
      [2, "Álgebra y Geometría Analítica"],
      [3, "Física I"],
      [4, "Inglés I"],
      [5, "Lógica y Estructuras Discretas"],
      [6, "Algoritmos y Estructura de Datos"],
      [7, "Arquitectura de Computadoras"],
      [8, "Sistemas y Procesos de Negocio"],
    ],
  },
  {
    year: "2.º Año",
    courses: [
      [9, "Análisis Matemático II", { cursada: [1, 2] }],
      [10, "Física II", { cursada: [1, 3] }],
      [11, "Ingeniería y Sociedad"],
      [12, "Inglés II", { cursada: [4] }],
      [13, "Sintaxis y Semántica de los Lenguajes", { cursada: [5, 6] }],
      [14, "Paradigmas de Programación", { cursada: [5, 6] }],
      [15, "Sistemas Operativos", { cursada: [7] }],
      [16, "Análisis de Sistemas de Información", { cursada: [6, 8] }],
    ],
  },
  {
    year: "3.º Año",
    courses: [
      [17, "Probabilidad y Estadísticas", { cursada: [1, 2] }],
      [18, "Economía", { aprobada: [1, 2] }],
      [19, "Bases de Datos", { cursada: [13, 16], aprobada: [5, 6] }],
      [20, "Desarrollo de Software", { cursada: [14, 16], aprobada: [5, 6] }],
      [21, "Comunicación de Datos", { aprobada: [3, 7] }],
      [22, "Análisis Numérico", { cursada: [9], aprobada: [1, 2] }],
      [23, "Diseño de Sistemas de Información", { cursada: [14, 16], aprobada: [4, 6, 8] }],
    ],
  },
  {
    year: "4.º Año",
    courses: [
      [24, "Legislación", { cursada: [11] }],
      [25, "Ingeniería y Calidad de Software", { cursada: [19, 20, 23], aprobada: [13, 14] }],
      [26, "Redes de Datos", { cursada: [15, 21] }],
      [27, "Investigación Operativa", { cursada: [17, 22] }],
      [28, "Simulación", { cursada: [17], aprobada: [9] }],
      [29, "Tecnologías para la Automatización", { cursada: [10, 22], aprobada: [9] }],
      [30, "Administración de Sistemas de Información", { cursada: [18, 23], aprobada: [16] }],
    ],
  },
  {
    year: "5.º Año",
    courses: [
      [31, "Inteligencia Artificial", { cursada: [28], aprobada: [17, 22] }],
      [32, "Ciencia de Datos", { cursada: [28], aprobada: [17, 19] }],
      [33, "Sistemas de Gestión", { cursada: [18, 27], aprobada: [23] }],
      [34, "Gestión Gerencial", { cursada: [24, 30], aprobada: [18] }],
      [35, "Seguridad en los Sistemas de Información", { cursada: [26, 30], aprobada: [20, 21] }],
      [36, "Proyecto Final", { cursada: [25, 26, 30], aprobada: [12, 20, 23] }],
    ],
  },
].map((year) => ({
  ...year,
  courses: year.courses.map(([id, name, requirements = {}]) => ({ id, name, requirements })),
}));

const statusLabels = {
  noCursada: "No Cursada",
  cursando: "Cursando",
  regular: "Regular",
  promocionada: "Promocionada",
};

const allCourses = curriculum.flatMap((year) => year.courses);
const courseById = new Map(allCourses.map((course) => [course.id, course]));
const curriculumElement = document.querySelector("#curriculum");
const announcement = document.querySelector("#live-announcement");
let progress = {};
let activeUser = null;
let authStateVersion = 0;
let saveQueue = Promise.resolve();
let gradeSaveTimer;

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginButton.disabled = true;
  loginMessage.classList.remove("is-success");
  loginMessage.textContent = "Conectando con Google...";

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithPopup(auth, provider);
  } catch (error) {
    console.error("No se pudo iniciar sesión con Google.", error);
    loginButton.disabled = false;
    loginMessage.textContent = getSignInErrorMessage(error);
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    if (gradeSaveTimer) {
      window.clearTimeout(gradeSaveTimer);
      gradeSaveTimer = undefined;
      saveProgress();
      await saveQueue;
    }
    await signOut(auth);
  } catch (error) {
    console.error("No se pudo cerrar la sesión.", error);
    announcement.textContent = "No se pudo cerrar la sesión. Intentá nuevamente.";
  }
});

function normalizeProgress(saved) {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};

  return Object.fromEntries(
    Object.entries(saved)
      .filter(([id, value]) => courseById.has(Number(id)) && value && typeof value === "object")
      .map(([id, value]) => {
        const status = Object.hasOwn(statusLabels, value.status) ? value.status : "noCursada";
        return [
          id,
          {
            status,
            grade: status === "promocionada" && isValidGrade(value.grade) ? Number(value.grade) : "",
          },
        ];
      }),
  );
}

function readStoredProgress(key) {
  try {
    return normalizeProgress(JSON.parse(localStorage.getItem(key) || "{}"));
  } catch (error) {
    console.error("No se pudo leer el progreso guardado en este dispositivo.", error);
    return {};
  }
}

function getUserProgressReference(uid) {
  return doc(database, "users", uid, "progress", "current");
}

function cacheUserProgress(uid, saved) {
  try {
    localStorage.setItem(`${USER_STORAGE_PREFIX}${uid}`, JSON.stringify(saved));
  } catch (error) {
    console.error("No se pudo guardar una copia local del progreso.", error);
    announcement.textContent = "No se pudo guardar una copia local del progreso.";
  }
}

async function loadUserProgress(user) {
  const reference = getUserProgressReference(user.uid);
  const snapshot = await getDoc(reference);

  if (snapshot.exists()) {
    const saved = normalizeProgress(snapshot.data().courses);
    cacheUserProgress(user.uid, saved);
    return saved;
  }

  const legacyProgress = readStoredProgress(STORAGE_KEY);
  const userProgress = Object.keys(legacyProgress).length
    ? legacyProgress
    : readStoredProgress(`${USER_STORAGE_PREFIX}${user.uid}`);

  if (Object.keys(userProgress).length > 0) {
    await setDoc(reference, { courses: userProgress, updatedAt: serverTimestamp() });
    cacheUserProgress(user.uid, userProgress);
    if (Object.keys(legacyProgress).length > 0) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (error) {
        console.error("No se pudo limpiar la copia anterior del progreso.", error);
      }
    }
  }

  return userProgress;
}

function saveProgress() {
  if (!activeUser) return;

  const uid = activeUser.uid;
  const snapshot = JSON.stringify(progress);
  cacheUserProgress(uid, progress);
  const courses = JSON.parse(snapshot);
  saveQueue = saveQueue
    .then(() =>
      setDoc(getUserProgressReference(uid), {
        courses,
        updatedAt: serverTimestamp(),
      }),
    )
    .catch((error) => {
      console.error("No se pudo guardar el progreso en Firebase.", error);
      announcement.textContent = "No se pudo sincronizar el progreso con Firebase. Revisá tu conexión.";
    });
}

function getSignInErrorMessage(error) {
  if (error.code === "auth/unauthorized-domain") {
    return "Este dominio no está autorizado en la configuración de Firebase Authentication.";
  }
  if (error.code === "auth/popup-closed-by-user") {
    return "Se cerró la ventana de Google antes de completar el ingreso.";
  }
  return "No se pudo iniciar sesión con Google. Intentá nuevamente.";
}

function getAccessErrorMessage(error) {
  if (error.code === "access-denied" || error.code === "permission-denied") {
    return "Este Gmail todavía no está habilitado.";
  }
  return "No se pudo verificar el acceso. Revisá la conexión y las reglas de Firestore.";
}

onAuthStateChanged(auth, async (user) => {
  const version = ++authStateVersion;

  if (!user) {
    activeUser = null;
    progress = {};
    if (gradeSaveTimer) window.clearTimeout(gradeSaveTimer);
    gradeSaveTimer = undefined;
    appShell.hidden = true;
    loginScreen.hidden = false;
    loginButton.disabled = false;
    renderCurriculum();
    updateStats();
    return;
  }

  activeUser = user;
  loginButton.disabled = true;
  loginMessage.classList.remove("is-success");
  loginMessage.textContent = "Verificando el acceso...";

  try {
    if (!user.emailVerified || !user.email?.toLowerCase().endsWith("@gmail.com")) {
      const error = new Error("Se requiere una cuenta Gmail verificada.");
      error.code = "access-denied";
      throw error;
    }

    const savedProgress = await loadUserProgress(user);
    if (version !== authStateVersion || auth.currentUser?.uid !== user.uid) return;

    progress = savedProgress;
    renderCurriculum();
    updateStats();
    loginMessage.textContent = "";
    loginScreen.hidden = true;
    appShell.hidden = false;
  } catch (error) {
    if (version !== authStateVersion) return;
    console.error("No se pudo autorizar o cargar el progreso del usuario.", error);
    activeUser = null;
    progress = {};
    appShell.hidden = true;
    loginScreen.hidden = false;
    loginButton.disabled = false;
    loginMessage.textContent = getAccessErrorMessage(error);
    renderCurriculum();
    updateStats();

    try {
      await signOut(auth);
    } catch (signOutError) {
      console.error("No se pudo cerrar la sesión después de rechazar el acceso.", signOutError);
    }
  }
});

function isValidGrade(value) {
  if (value === "" || value === null || value === undefined) return false;
  const grade = Number(value);
  return Number.isInteger(grade) && grade >= 6 && grade <= 10;
}

function getCourseProgress(id) {
  return progress[id] || { status: "noCursada", grade: "" };
}

function hasCoursework(id) {
  const status = getCourseProgress(id).status;
  return status === "regular" || status === "promocionada";
}

function hasPassed(id) {
  return getCourseProgress(id).status === "promocionada";
}

function renderRequirements(requirements) {
  const groups = [
    ["cursada", "Cursada"],
    ["aprobada", "Aprobada"],
  ].filter(([key]) => requirements[key]?.length);

  if (groups.length === 0) return "";

  const renderedGroups = groups
    .map(([key, label]) => {
      const completed = key === "cursada" ? hasCoursework : hasPassed;
      const chips = requirements[key]
        .map((id) => {
          const subject = courseById.get(id);
          const met = completed(id);
          return `<span class="requirement-chip${met ? " is-met" : ""}" title="${escapeHtml(subject.name)}: ${met ? "cumplida" : "pendiente"}">${id}</span>`;
        })
        .join("");

      return `<div class="requirement-group"><span class="requirement-label">${label}:</span><div class="requirement-chips">${chips}</div></div>`;
    })
    .join("");

  return `<div class="requirements">${renderedGroups}</div>`;
}

function renderCourse(course) {
  const saved = getCourseProgress(course.id);
  const gradeControl =
    saved.status === "promocionada"
      ? `<label class="grade-field" for="grade-${course.id}">
          <input class="grade-input" id="grade-${course.id}" data-grade="${course.id}" type="number" min="6" max="10" step="1" inputmode="numeric" value="${saved.grade}" aria-label="Nota final de ${escapeHtml(course.name)}" placeholder="—" />
        </label>`
      : '<span class="grade-slot" aria-hidden="true">—</span>';
  const requirements =
    saved.status === "noCursada" ? renderRequirements(course.requirements) : "";

  return `<article class="course-card" data-course="${course.id}" data-status="${saved.status}">
    <div class="course-title-row">
      <span class="course-number">${course.id}</span>
      <span class="course-name">${escapeHtml(course.name)}</span>
    </div>
    <div class="course-status">
      <label class="sr-only" for="status-${course.id}">Estado de ${escapeHtml(course.name)}</label>
      <select class="status-select" id="status-${course.id}" data-status-select="${course.id}">
        ${Object.entries(statusLabels)
          .map(([value, label]) => `<option value="${value}"${saved.status === value ? " selected" : ""}>${label}</option>`)
          .join("")}
      </select>
    </div>
    ${gradeControl}
    ${requirements || '<div class="requirements-placeholder" aria-hidden="true"></div>'}
  </article>`;
}

function renderCurriculum() {
  const openYears = new Set(
    [...curriculumElement.querySelectorAll(".year-column[open]")].map((year) => year.dataset.year),
  );
  const isInitialRender = curriculumElement.childElementCount === 0;

  curriculumElement.innerHTML = curriculum
    .map((year, index) => {
      const promotedCount = year.courses.filter(
        (course) => getCourseProgress(course.id).status === "promocionada",
      ).length;
      const regularCount = year.courses.filter(
        (course) => getCourseProgress(course.id).status === "regular",
      ).length;
      const coursingCount = year.courses.filter(
        (course) => getCourseProgress(course.id).status === "cursando",
      ).length;
      const pendingCount = year.courses.length - promotedCount - regularCount - coursingCount;
      const promotedProgress = (promotedCount / year.courses.length) * 100;
      const regularProgress = (regularCount / year.courses.length) * 100;
      const coursingProgress = (coursingCount / year.courses.length) * 100;
      const summaryLabel = `${year.year}: ${promotedCount} promocionadas, ${regularCount} regulares, ${coursingCount} cursando, ${pendingCount} pendientes`;

      return `<details class="year-column" data-year="${year.year}"${openYears.has(year.year) || (isInitialRender && index === 0) ? " open" : ""}>
        <summary class="year-heading" aria-label="${summaryLabel}" style="--promoted-progress:${promotedProgress}%;--regular-progress:${regularProgress}%;--coursing-progress:${coursingProgress}%">
          <span class="year-name">${year.year}</span>
          <span class="year-toggle-icon" aria-hidden="true"></span>
        </summary>
        <div class="course-list">
          <div class="course-list-head" aria-hidden="true">
            <span>Materia</span><span>Estado</span><span>Nota</span><span>Correlativas</span>
          </div>
          ${year.courses.map(renderCourse).join("")}
        </div>
      </details>`;
    })
    .join("");
}

function updateStats() {
  const promoted = allCourses.filter((course) => getCourseProgress(course.id).status === "promocionada");
  const graded = promoted
    .map((course) => Number(getCourseProgress(course.id).grade))
    .filter(isValidGrade);
  const average = graded.length
    ? (graded.reduce((sum, grade) => sum + grade, 0) / graded.length).toFixed(2)
    : "—";
  const progressPercent = Math.round((promoted.length / allCourses.length) * 100);
  const inProgressCourses = allCourses.filter(
    (course) => getCourseProgress(course.id).status === "cursando",
  );

  document.querySelector("#progress-value").textContent = progressPercent;
  document.querySelector("#progress-bar").style.width = `${progressPercent}%`;
  document.querySelector(".progress-track").setAttribute("aria-valuenow", progressPercent);
  document.querySelector("#approved-count").textContent = promoted.length;
  document.querySelector("#average-value").textContent = average;
  document.querySelector("#average-count").textContent = graded.length;
  document.querySelector("#in-progress-count").textContent = inProgressCourses.length;
  document.querySelector("#in-progress-courses").innerHTML =
    inProgressCourses.length > 0
      ? inProgressCourses
          .map((course) => `<span><strong>${course.id}</strong> - ${escapeHtml(course.name)}</span>`)
          .join("")
      : "—";
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function updateGrade(gradeInput) {
  const id = gradeInput.dataset.grade;
  const value = gradeInput.value;
  progress[id] = { ...getCourseProgress(id), grade: isValidGrade(value) ? Number(value) : "" };
  updateStats();
}

curriculumElement.addEventListener("change", (event) => {
  const statusSelect = event.target.closest("[data-status-select]");
  if (statusSelect) {
    const id = statusSelect.dataset.statusSelect;
    const previous = progress[id] || {};
    progress[id] = {
      status: statusSelect.value,
      grade: statusSelect.value === "promocionada" ? previous.grade ?? "" : "",
    };
    saveProgress();
    renderCurriculum();
    updateStats();
    announcement.textContent = `${courseById.get(Number(id)).name}: ${statusLabels[statusSelect.value]}.`;
    return;
  }

  const gradeInput = event.target.closest("[data-grade]");
  if (gradeInput) {
    if (gradeSaveTimer) window.clearTimeout(gradeSaveTimer);
    const enteredValue = gradeInput.value;
    const invalidGrade = enteredValue !== "" && !isValidGrade(enteredValue);
    if (invalidGrade) gradeInput.value = "";
    updateGrade(gradeInput);
    saveProgress();
    announcement.textContent = invalidGrade
      ? "La nota no es válida y se eliminó. Volvé a ingresar un número entero entre 6 y 10."
      : isValidGrade(gradeInput.value)
        ? `Promedio actualizado: ${document.querySelector("#average-value").textContent}.`
        : "Ingresá una nota entera entre 6 y 10 para incluirla en el promedio.";
  }
});

curriculumElement.addEventListener("input", (event) => {
  const gradeInput = event.target.closest("[data-grade]");
  if (gradeInput) {
    updateGrade(gradeInput);
    if (gradeSaveTimer) window.clearTimeout(gradeSaveTimer);
    gradeSaveTimer = window.setTimeout(() => {
      gradeSaveTimer = undefined;
      saveProgress();
    }, 500);
  }
});

renderCurriculum();
updateStats();
