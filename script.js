const STORAGE_TASKS = "studysync_tasks";

const START_HOUR = 8;
const END_HOUR = 20;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const priorityRank = {
  High: 0,
  Medium: 1,
  Low: 2,
};

const pad2 = (value) => String(value).padStart(2, "0");

const toLocalISO = (date) => {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};

const parseLocalDate = (value) => {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const startOfWeek = (date, weekStart = 0) => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = (day - weekStart + 7) % 7;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
};

const addDays = (date, amount) => {
  const d = new Date(date);
  d.setDate(d.getDate() + amount);
  return d;
};

const formatDateRange = (start) => {
  const end = addDays(start, 6);
  const options = { month: "short", day: "numeric" };
  const startLabel = start.toLocaleDateString(undefined, options);
  const endLabel = end.toLocaleDateString(undefined, options);
  return `${startLabel} - ${endLabel}`;
};

const formatTime = (minutes) => {
  const hour24 = Math.floor(minutes / 60);
  const min = minutes % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${pad2(min)} ${period}`;
};

const loadTasks = () => {
  try {
    const raw = localStorage.getItem(STORAGE_TASKS);
    return raw ? JSON.parse(raw) : [];
  } catch (error) {
    return [];
  }
};

const saveTasks = (tasks) => {
  localStorage.setItem(STORAGE_TASKS, JSON.stringify(tasks));
};

const renderTaskList = () => {
  const list = $("#taskList");
  if (!list) return;

  const tasks = loadTasks();
  list.innerHTML = "";

  if (tasks.length === 0) {
    const empty = document.createElement("p");
    empty.className = "subtitle";
    empty.textContent = "No tasks yet. Add one above to get started.";
    list.appendChild(empty);
    return;
  }

  tasks.forEach((task) => {
    const card = document.createElement("div");
    card.className = `task-card priority-${task.priority}`;
    if (task.completed) card.classList.add("completed");

    const main = document.createElement("div");
    main.className = "task-main";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-checkbox";
    checkbox.checked = !!task.completed;
    checkbox.addEventListener("change", () => {
      task.completed = checkbox.checked;
      saveTasks(tasks);
      renderTaskList();
      renderSchedule();
      updateDashboard();
    });

    const info = document.createElement("div");
    info.className = "task-info";
    const title = document.createElement("h4");
    title.textContent = task.name;
    const meta = document.createElement("p");
    meta.textContent = `${task.subject} • ${task.duration}h • Due ${task.deadline}`;
    info.appendChild(title);
    info.appendChild(meta);

    main.appendChild(checkbox);
    main.appendChild(info);

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const priority = document.createElement("span");
    priority.className = `priority-badge ${task.priority.toLowerCase()}`;
    priority.textContent = task.priority;

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-btn";
    deleteBtn.type = "button";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => {
      const filtered = tasks.filter((item) => item.id !== task.id);
      saveTasks(filtered);
      renderTaskList();
      renderSchedule();
      updateDashboard();
    });

    actions.appendChild(priority);
    actions.appendChild(deleteBtn);

    card.appendChild(main);
    card.appendChild(actions);
    list.appendChild(card);
  });
};

const updateDashboard = () => {
  const taskCountEl = $("#taskCount");
  if (!taskCountEl) return;

  const tasks = loadTasks();
  const todayIso = toLocalISO(new Date());
  const todaysTasks = tasks.filter((task) => task.deadline === todayIso);
  const computedHours = todaysTasks.reduce((sum, task) => {
    const value = Number(task.duration || 0);
    return Number.isNaN(value) ? sum : sum + value;
  }, 0);
  const storedHours = Number(localStorage.getItem("studysync_study_hours"));
  const plannedHours = !Number.isNaN(storedHours) && storedHours > 0 ? storedHours : computedHours;
  const completedCount = tasks.filter((task) => task.completed).length;
  const productivity = tasks.length === 0 ? 0 : Math.round((completedCount / tasks.length) * 100);

  const studyHoursEl = $("#studyHours");
  const productivityEl = $("#productivityPercent");
  const productivityBar = $("#productivityBar");
  const streakEl = $("#streakCount");
  const welcomeEl = $("#welcomeText");
  const todayDateEl = $("#todayDate");
  const profileNameEl = $(".profile-pill span");

  taskCountEl.textContent = todaysTasks.length;
  if (studyHoursEl) studyHoursEl.textContent = `${plannedHours}h`;
  if (productivityEl) productivityEl.textContent = `${productivity}%`;
  if (productivityBar) productivityBar.style.width = `${productivity}%`;
  if (streakEl) streakEl.textContent = Math.min(7, completedCount).toString();
  if (welcomeEl) {
    const savedName = localStorage.getItem("studysync_user_name");
    welcomeEl.textContent = savedName ? `Welcome back, ${savedName}` : "Welcome back";
  }
  if (todayDateEl) todayDateEl.textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  if (profileNameEl) {
    const savedName = localStorage.getItem("studysync_user_name");
    if (savedName) profileNameEl.textContent = savedName;
  }
};

let currentWeekStart = startOfWeek(new Date(), 0);

const buildDailySchedule = (dateIso) => {
  const tasks = loadTasks();
  const dueToday = tasks
    .filter((task) => task.deadline === dateIso && !task.completed)
    .sort((a, b) => (priorityRank[a.priority] || 3) - (priorityRank[b.priority] || 3));

  const schedule = [];
  let cursor = START_HOUR * 60;

  dueToday.forEach((task) => {
    const durationMinutes = Math.max(30, Number(task.duration || 0) * 60);
    const start = cursor;
    const end = start + durationMinutes;
    cursor = end;
    schedule.push({ task, start, end });
  });

  return schedule;
};

const buildTimeLabels = () => {
  const times = $("#calendarTimes");
  if (!times) return;

  times.innerHTML = "";
  for (let hour = START_HOUR; hour < END_HOUR; hour += 1) {
    const label = document.createElement("div");
    label.className = "calendar-time-label";
    label.textContent = formatTime(hour * 60);
    times.appendChild(label);
  }
};

const buildDayHeaders = () => {
  const head = $("#calendarHead");
  if (!head) return;

  head.innerHTML = "";
  const spacer = document.createElement("div");
  spacer.className = "calendar-head-spacer";
  head.appendChild(spacer);

  const todayIso = toLocalISO(new Date());
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(currentWeekStart, i);
    const cell = document.createElement("div");
    cell.className = "calendar-head-day";
    cell.textContent = date.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    if (toLocalISO(date) === todayIso) cell.classList.add("is-today");
    head.appendChild(cell);
  }
};

const buildDayColumns = () => {
  const days = $("#calendarDays");
  if (!days) return;

  days.innerHTML = "";
  const dayHeight = (END_HOUR - START_HOUR) * 60;
  const todayIso = toLocalISO(new Date());

  for (let i = 0; i < 7; i += 1) {
    const date = addDays(currentWeekStart, i);
    const column = document.createElement("div");
    column.className = "calendar-day-column";
    column.dataset.date = toLocalISO(date);
    if (column.dataset.date === todayIso) column.classList.add("is-today");

    const label = document.createElement("div");
    label.className = "calendar-day-label";
    label.textContent = date.toLocaleDateString(undefined, {
      weekday: "long",
    });

    const inner = document.createElement("div");
    inner.className = "calendar-day-inner";
    inner.style.height = `${dayHeight}px`;

    column.appendChild(label);
    column.appendChild(inner);
    days.appendChild(column);
  }
};

const placeTasks = () => {
  const tasks = loadTasks();
  const columns = $$(".calendar-day-column");
  const emptyState = $("#calendarEmpty");
  let visibleEvents = 0;

  columns.forEach((column) => {
    const inner = $(".calendar-day-inner", column);
    if (inner) inner.innerHTML = "";

    const date = column.dataset.date;
    const dayTasks = tasks
      .filter((task) => task.deadline === date)
      .sort((a, b) => (priorityRank[a.priority] || 3) - (priorityRank[b.priority] || 3));

    let cursor = START_HOUR * 60;
    dayTasks.forEach((task) => {
      const durationMinutes = Math.max(30, Number(task.duration || 0) * 60);
      const start = cursor;
      const end = start + durationMinutes;
      cursor = end;

      const top = (start - START_HOUR * 60);
      const maxHeight = (END_HOUR * 60 - start);
      const height = Math.max(32, Math.min(durationMinutes, maxHeight));

      const event = document.createElement("div");
      event.className = `calendar-event ${task.priority.toLowerCase()}`;
      if (task.completed) event.classList.add("completed");
      if (end > END_HOUR * 60) event.classList.add("overflow");

      event.style.top = `${Math.max(0, top)}px`;
      event.style.height = `${height}px`;

      const title = document.createElement("div");
      title.className = "event-title";
      title.textContent = task.name;

      const meta = document.createElement("div");
      meta.className = "event-meta";
      meta.textContent = `${task.subject} • ${formatTime(start)} - ${formatTime(end)}`;

      event.appendChild(title);
      event.appendChild(meta);

      event.addEventListener("click", () => {
        task.completed = !task.completed;
        saveTasks(tasks);
        renderTaskList();
        renderSchedule();
        updateDashboard();
      });

      if (inner) inner.appendChild(event);
      visibleEvents += 1;
    });
  });

  if (emptyState) {
    emptyState.style.display = visibleEvents === 0 ? "flex" : "none";
  }
};

const renderSchedule = () => {
  if (!$("#calendarDays")) return;
  buildTimeLabels();
  buildDayHeaders();
  buildDayColumns();
  placeTasks();

  const weekRange = $("#weekRange");
  if (weekRange) weekRange.textContent = formatDateRange(currentWeekStart);

  const picker = $("#weekPicker");
  if (picker) picker.value = toLocalISO(currentWeekStart);
};

const initScheduleControls = () => {
  const prevBtn = $("#prevWeek");
  const nextBtn = $("#nextWeek");
  const todayBtn = $("#todayBtn");
  const picker = $("#weekPicker");
  const syncBtn = $("#syncTasksBtn");

  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      currentWeekStart = addDays(currentWeekStart, -7);
      renderSchedule();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      currentWeekStart = addDays(currentWeekStart, 7);
      renderSchedule();
    });
  }

  if (todayBtn) {
    todayBtn.addEventListener("click", () => {
      currentWeekStart = startOfWeek(new Date(), 0);
      renderSchedule();
    });
  }

  if (picker) {
    picker.addEventListener("change", (event) => {
      const value = event.target.value;
      const picked = parseLocalDate(value);
      if (picked) {
        currentWeekStart = startOfWeek(picked, 0);
        renderSchedule();
      }
    });
  }

  if (syncBtn) {
    syncBtn.addEventListener("click", () => {
      renderSchedule();
    });
  }
};

const initTasks = () => {
  const form = $("#taskForm");
  if (!form) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const name = $("#taskName").value.trim();
    const subject = $("#subject").value.trim();
    const duration = Number($("#duration").value);
    const deadline = $("#deadline").value;
    const priority = $("#priority").value;

    if (!name || !subject || !deadline || Number.isNaN(duration)) return;

    const tasks = loadTasks();
    const task = {
      id: `${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name,
      subject,
      duration,
      deadline,
      priority,
      completed: false,
    };

    tasks.push(task);
    saveTasks(tasks);
    form.reset();
    renderTaskList();
    renderSchedule();
    updateDashboard();
  });

  renderTaskList();
};

const initLogin = () => {
  const form = $("#profileForm");
  if (!form) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("#name")?.value?.trim();
    if (name) {
      localStorage.setItem("studysync_user_name", name);
    }
    const hours = Number($("#hours")?.value);
    if (!Number.isNaN(hours)) {
      localStorage.setItem("studysync_study_hours", String(hours));
    }
    window.location.href = "dashboard.html";
  });
};

const init = () => {
  initLogin();
  initTasks();
  updateDashboard();
  initScheduleControls();
  renderSchedule();
  renderAdvisorPanels();
};

document.addEventListener("DOMContentLoaded", init);

// Dashboard helpers
const goToTasks = () => {
  window.location.href = "tasks.html";
};

const goToSchedule = () => {
  window.location.href = "schedule.html";
};

const generateSchedule = () => {
  renderSchedule();
};

const getGeminiKey = () => "AIzaSyBzPFVF-Yo5AZ5zmTb8qmcbtSt__IOApQU";

const resolveGeminiModel = async (key) => {
  const preferredModels = [
    "gemini-2.0-flash",
    "gemini-2.0-flash-001",
    "gemini-2.5-flash",
    "gemini-2.5-flash-preview-05-20",
    "gemini-1.5-flash-001",
    "gemini-1.5-flash",
  ];

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
    );

    if (!response.ok) {
      const errorText = await response.text();
      return { model: "gemini-2.0-flash", source: "fallback", error: errorText };
    }

    const data = await response.json();
    const models = (data?.models || [])
      .map((model) => model?.name?.replace("models/", ""))
      .filter(Boolean);

    const generateModels = (data?.models || [])
      .filter((model) => (model.supportedGenerationMethods || []).includes("generateContent"))
      .map((model) => model?.name?.replace("models/", ""))
      .filter(Boolean);

    const candidates = generateModels.length > 0 ? generateModels : models;
    for (const preferred of preferredModels) {
      if (candidates.includes(preferred)) {
        return { model: preferred, source: "list" };
      }
    }

    if (candidates[0]) {
      return { model: candidates[0], source: "list" };
    }

    return { model: "gemini-2.0-flash", source: "fallback" };
  } catch (error) {
    return { model: "gemini-2.0-flash", source: "fallback", error: error?.message || error };
  }
};

const buildAIPrompt = () => {
  const today = new Date();
  const todayIso = toLocalISO(today);
  const tasks = loadTasks();
  const todaySchedule = buildDailySchedule(todayIso);

  const taskLines = tasks.map((task) => {
    return `- ${task.name} (${task.subject}), ${task.duration}h, priority ${task.priority}, due ${task.deadline}, completed: ${task.completed ? "yes" : "no"}`;
  });

  const scheduleLines = todaySchedule.map((block) => {
    return `- ${formatTime(block.start)} to ${formatTime(block.end)}: ${block.task.name}`;
  });

  return `You are a study coach. Provide guidance for today's plan.\n\nToday: ${today.toDateString()}\n\nTasks:\n${taskLines.join("\n") || "No tasks."}\n\nDraft schedule:\n${scheduleLines.join("\n") || "No schedule for today."}\n\nRespond with: (1) what to do first, (2) suggested order for the day, (3) time-management tips, (4) one short motivational line. Keep it under 120 words.`;
};

const buildLocalAdvice = () => {
  const todayIso = toLocalISO(new Date());
  const tasks = loadTasks();
  const incomplete = tasks.filter((task) => !task.completed);
  const sorted = [...incomplete].sort((a, b) => {
    const dateDiff = a.deadline.localeCompare(b.deadline);
    if (dateDiff !== 0) return dateDiff;
    return (priorityRank[a.priority] || 3) - (priorityRank[b.priority] || 3);
  });

  const todayTasks = sorted.filter((task) => task.deadline === todayIso);
  const topTask = todayTasks[0] || sorted[0];
  const schedule = buildDailySchedule(todayIso);

  const firstStep = topTask
    ? `Start with: ${topTask.name} (${topTask.subject}).`
    : "Start with a small warm-up task to build momentum.";

  const order = sorted.slice(0, 4).map((task, index) => {
    return `${index + 1}. ${task.name} (${task.priority})`;
  });

  const orderText = order.length > 0 ? order.join(" ") : "No tasks found. Add tasks and regenerate.";
  const timeTip = schedule.length > 0
    ? "Stick to the first two blocks before checking messages or social media."
    : "Block 60–90 minutes for your top priority, then take a short break.";

  return [
    firstStep,
    `Suggested order: ${orderText}`,
    `Tip: ${timeTip}`,
    "You’re building consistency. Keep going.",
  ].join("\n");
};

const renderAdvisorPanels = () => {
  const tasksBox = $("#advisorTasks");
  const calendarBox = $("#advisorCalendar");
  if (!tasksBox && !calendarBox) return;

  const tasks = loadTasks();
  const sorted = [...tasks].sort((a, b) => {
    const dateDiff = a.deadline.localeCompare(b.deadline);
    if (dateDiff !== 0) return dateDiff;
    return (priorityRank[a.priority] || 3) - (priorityRank[b.priority] || 3);
  });

  if (tasksBox) {
    if (sorted.length === 0) {
      tasksBox.textContent = "No tasks yet. Add tasks to get a ranked list.";
    } else {
      const list = sorted.slice(0, 5).map((task, index) => {
        return `${index + 1}. ${task.name} • ${task.subject} • Due ${task.deadline}`;
      });
      tasksBox.textContent = list.join("\n");
    }
  }

  if (calendarBox) {
    const todayIso = toLocalISO(new Date());
    const schedule = buildDailySchedule(todayIso);
    if (schedule.length === 0) {
      calendarBox.textContent = "No schedule blocks today. Sync tasks or adjust deadlines.";
    } else {
      const lines = schedule.slice(0, 4).map((block) => {
        return `• ${formatTime(block.start)} - ${formatTime(block.end)}: ${block.task.name}`;
      });
      calendarBox.textContent = lines.join("\n");
    }
  }
};

const getAISuggestions = async () => {
  const output = $("#aiOutput");
  if (!output) return;

  const tasks = loadTasks();
  if (tasks.length === 0) {
    output.textContent = "Add a few tasks first and I will build a plan for you.";
    return;
  }

  const key = getGeminiKey();
  if (!key) {
    output.textContent = "Gemini key is required to generate AI advice.";
    return;
  }

  output.textContent = "Thinking through your schedule...";

  try {
    const modelInfo = await resolveGeminiModel(key);
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelInfo.model}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: buildAIPrompt() }],
            },
          ],
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 220,
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      if (response.status === 429 || /RESOURCE_EXHAUSTED/.test(errorText)) {
        output.textContent = buildLocalAdvice();
        return;
      }
      throw new Error(`Gemini error ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text)
      .join("");

    output.textContent = text?.trim() || "No response returned from Gemini.";
  } catch (error) {
    output.textContent = [
      "Unable to reach Gemini.",
      "Check your API key and connection.",
      "If you opened the file directly (file://), run a local server.",
      `Details: ${error?.message || error}`,
      "",
      "Fallback advice:",
      buildLocalAdvice(),
    ].join("\n");
  }
};

window.goToTasks = goToTasks;
window.goToSchedule = goToSchedule;
window.getAISuggestions = getAISuggestions;
window.generateSchedule = generateSchedule;
