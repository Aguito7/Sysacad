const STORAGE_KEY = "micarrera-progress-v1";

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
let progress = loadProgress();

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};

    return Object.fromEntries(
      Object.entries(saved)
        .filter(([id, value]) => courseById.has(Number(id)) && value && typeof value === "object")
        .map(([id, value]) => [
          id,
          {
            status: Object.hasOwn(statusLabels, value.status) ? value.status : "noCursada",
            grade: isValidGrade(value.grade) ? Number(value.grade) : "",
          },
        ]),
    );
  } catch (error) {
    console.error("No se pudo leer el progreso guardado.", error);
    return {};
  }
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    console.error("No se pudo guardar el progreso.", error);
    announcement.textContent = "No se pudo guardar el progreso en este dispositivo.";
  }
}

function isValidGrade(value) {
  if (value === "" || value === null || value === undefined) return false;
  const grade = Number(value);
  return Number.isFinite(grade) && grade >= 1 && grade <= 10;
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
      ? `<label class="grade-field" for="grade-${course.id}">Nota final
          <input class="grade-input" id="grade-${course.id}" data-grade="${course.id}" type="number" min="1" max="10" step="0.01" inputmode="decimal" value="${saved.grade}" aria-label="Nota final de ${escapeHtml(course.name)}" placeholder="—" />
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
  saveProgress();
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
    updateGrade(gradeInput);
    const value = gradeInput.value;
    announcement.textContent = isValidGrade(value)
      ? `Promedio actualizado: ${document.querySelector("#average-value").textContent}.`
      : "Ingresá una nota entre 1 y 10 para incluirla en el promedio.";
  }
});

curriculumElement.addEventListener("input", (event) => {
  const gradeInput = event.target.closest("[data-grade]");
  if (gradeInput) updateGrade(gradeInput);
});

renderCurriculum();
updateStats();
