/*
  script.js — controls what AYYEL (أَيَّل) DOES.

  The big idea:
    1. We keep all tasks in a JavaScript list (an "array") called `tasks`.
    2. Whenever something changes, we SAVE that list and REDRAW the page from it.
  The array is the "truth"; the page is just a picture of it.

  Stage 3 added: category, priority, due date, search and filters.
  Stage 4 added: dark mode, a greeting, and animations.
  Stage 5 added: Today and Calendar views, reminders, and "install as an app".
  AYYEL rebrand: Arabic text, sidebar life areas, the daily briefing numbers,
                 SVG icons, and the phone's bottom bar.

  Note: the storage names below still start with "myday-" on purpose.
  Changing them would make the app "forget" every task already saved on your phone.
*/


// ---------- 1. Find the parts of the page we need ----------
const taskForm = document.getElementById("task-form");
const taskInput = document.getElementById("task-input");
const categoryInput = document.getElementById("category-input");
const priorityInput = document.getElementById("priority-input");
const dueInput = document.getElementById("due-input");
const timeInput = document.getElementById("time-input");
const captureCard = document.getElementById("capture");
const quickAddButton = document.getElementById("quick-add");

const toolbar = document.getElementById("toolbar");
const searchInput = document.getElementById("search-input");
const categoryFilter = document.getElementById("category-filter");
const filterButtons = document.querySelectorAll(".filter-btn");

// The view buttons exist twice (sidebar + phone bottom bar), so we grab ALL of them.
const viewTabs = document.querySelectorAll(".view-tab");
const todayCounts = document.querySelectorAll(".tab-count");
const areaLinks = document.querySelectorAll(".area-link");
const tasksHeading = document.getElementById("tasks-heading");

const calendar = document.getElementById("calendar");
const calendarTitle = document.getElementById("calendar-title");
const calendarGrid = document.getElementById("calendar-grid");
const prevMonthButton = document.getElementById("prev-month");
const nextMonthButton = document.getElementById("next-month");

const taskCounter = document.getElementById("task-counter");
const taskList = document.getElementById("task-list");
const emptyMessage = document.getElementById("empty-message");

// The 4 numbers of the daily briefing
const statToday = document.getElementById("stat-today");
const statOverdue = document.getElementById("stat-overdue");
const statLeft = document.getElementById("stat-left");
const statProgressText = document.getElementById("stat-progress-text");
const statProgress = document.getElementById("stat-progress");
const statProgressBar = document.getElementById("stat-progress-bar");

const themeToggle = document.getElementById("theme-toggle");
const notifyButton = document.getElementById("notify-btn");
const greetingTitle = document.getElementById("greeting");
const todayLine = document.getElementById("today-line");
const toastArea = document.getElementById("toast-area");

// The names we save things under in the browser's storage. (Do NOT rename!)
const STORAGE_KEY = "myday-tasks";
const THEME_KEY = "myday-theme";
const VIEW_KEY = "myday-view";

// Arabic words, with Western digits (1, 2, 3) to match the Inter font.
const LOCALE = "ar-EG-u-nu-latn";

// Saved tasks keep English values ("Work"); these are the Arabic words we SHOW.
const CATEGORY_LABELS = { Work: "العمل", Ministry: "الخدمة", Personal: "شخصي", Home: "المنزل" };
const PRIORITY_LABELS = { high: "أولوية عالية", medium: "أولوية متوسطة", low: "أولوية منخفضة" };


// ---------- 2. The app's "state" (what we remember while the page is open) ----------
// Each task is an "object" that looks like:
// { id: 1712345678, text: "شراء خبز", done: false, category: "Home",
//   priority: "medium", dueDate: "2026-12-06", dueTime: "15:30", notified: false }
let tasks = loadTasks();

let currentStatus = "all";    // "all", "active" or "completed"
let currentCategory = "all";  // "all" or a category name
let searchText = "";

let currentView = loadSetting(VIEW_KEY, "all");
if (!["all", "today", "calendar"].includes(currentView)) {
    currentView = "all";
}

let calendarMonth = new Date();
let selectedDate = todayString();

let newTaskId = null;


// ---------- 3. Saving and loading ----------

function saveTasks() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (error) {
        console.warn("Could not save tasks:", error);
    }
}

function loadTasks() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        const list = saved ? JSON.parse(saved) : [];

        return list.map(function (task) {
            return {
                id: task.id,
                text: task.text,
                done: task.done,
                // An unknown category falls back to "Personal" so nothing breaks
                category: CATEGORY_LABELS[task.category] ? task.category : "Personal",
                priority: PRIORITY_LABELS[task.priority] ? task.priority : "medium",
                dueDate: task.dueDate || "",
                dueTime: task.dueTime || "",
                notified: task.notified || false
            };
        });
    } catch (error) {
        return [];
    }
}

function saveSetting(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch (error) {
        console.warn("Could not save setting:", error);
    }
}
function loadSetting(key, fallback) {
    try {
        return localStorage.getItem(key) || fallback;
    } catch (error) {
        return fallback;
    }
}


// ---------- 4. Date, time and word helpers ----------

function toDateString(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
}

function todayString() {
    return toDateString(new Date());
}

function parseDate(dateText) {
    const parts = dateText.split("-");
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

// "2026-12-06" → "الأحد، 6 ديسمبر"
function formatDate(dateText) {
    return parseDate(dateText).toLocaleDateString(LOCALE, { weekday: "long", month: "long", day: "numeric" });
}

// "15:30" → "3:30 م"
function formatTime(timeText) {
    const parts = timeText.split(":");
    const date = new Date(2000, 0, 1, Number(parts[0]), Number(parts[1]));
    return date.toLocaleTimeString(LOCALE, { hour: "numeric", minute: "2-digit" });
}

function reminderMoment(task) {
    const date = parseDate(task.dueDate);
    const parts = task.dueTime.split(":");
    date.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
    return date;
}

function byDueDate(a, b) {
    const aKey = (a.dueDate || "9999-99-99") + (a.dueTime || "99:99");
    const bKey = (b.dueDate || "9999-99-99") + (b.dueTime || "99:99");
    return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
}

// Arabic counts change their word with the number:
// 1 مهمة واحدة · 2 مهمتان · 3–10 مهام · 11+ مهمة
function countTasks(n) {
    if (n === 0) return "لا مهام";
    if (n === 1) return "مهمة واحدة";
    if (n === 2) return "مهمتان";
    if (n <= 10) return n + " مهام";
    return n + " مهمة";
}

// Makes a small SVG icon from the icon library in index.html, e.g. createIcon("i-bell").
function createIcon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#" + name);
    svg.appendChild(use);
    return svg;
}


// ---------- 5. Choosing which tasks to show ----------

function getFilteredTasks() {
    return tasks.filter(function (task) {
        if (currentStatus === "active" && task.done) return false;
        if (currentStatus === "completed" && !task.done) return false;
        if (currentCategory !== "all" && task.category !== currentCategory) return false;
        if (searchText !== "" && !task.text.toLowerCase().includes(searchText)) return false;
        return true;
    });
}

function getTodayTasks() {
    const today = todayString();
    return tasks
        .filter(function (task) {
            return !task.done && task.dueDate !== "" && task.dueDate <= today;
        })
        .sort(byDueDate);
}

function getTasksOn(dateText) {
    return tasks
        .filter(function (task) { return task.dueDate === dateText; })
        .sort(byDueDate);
}

function getVisibleTasks() {
    if (currentView === "today") return getTodayTasks();
    if (currentView === "calendar") return getTasksOn(selectedDate);
    return getFilteredTasks();
}


// ---------- 6. Drawing the page ----------

function renderTasks() {
    toolbar.hidden = currentView !== "all";
    calendar.hidden = currentView !== "calendar";

    if (currentView === "all") {
        tasksHeading.textContent = currentCategory === "all"
            ? "كل المهام"
            : "مهام " + CATEGORY_LABELS[currentCategory];
    } else if (currentView === "today") {
        tasksHeading.textContent = "اليوم";
    } else {
        tasksHeading.textContent = "مهام " + formatDate(selectedDate);
        renderCalendar();
    }

    const visibleTasks = getVisibleTasks();

    taskList.innerHTML = "";
    visibleTasks.forEach(function (task) {
        taskList.appendChild(createTaskElement(task));
    });
    newTaskId = null;

    updateCounter(visibleTasks);
    updateTodayCount();
    updateStats();
    updateAreas();
    updateEmptyMessage(visibleTasks);
}

function updateCounter(visibleTasks) {
    if (currentView === "today") {
        const n = visibleTasks.length;
        taskCounter.textContent = n === 0 ? "" : countTasks(n) + " لليوم أو متأخرة";
        return;
    }
    if (currentView === "calendar") {
        taskCounter.textContent = "";
        return;
    }

    const left = tasks.filter(function (task) { return !task.done; }).length;
    if (tasks.length === 0) {
        taskCounter.textContent = "";
    } else if (left === 0) {
        taskCounter.textContent = "أنجزت كل شيء. أحسنت!";
    } else {
        taskCounter.textContent = "متبقٍ: " + countTasks(left);
    }
}

// The little number bubble on both "Today" buttons.
function updateTodayCount() {
    const n = getTodayTasks().length;
    todayCounts.forEach(function (bubble) {
        bubble.textContent = n;
        bubble.hidden = n === 0;
    });
}

// The daily briefing: due today, overdue, still open, and % finished.
function updateStats() {
    const today = todayString();
    let dueToday = 0;
    let overdue = 0;
    let left = 0;
    let done = 0;

    tasks.forEach(function (task) {
        if (task.done) {
            done++;
            return;
        }
        left++;
        if (task.dueDate === today) dueToday++;
        if (task.dueDate !== "" && task.dueDate < today) overdue++;
    });

    const percent = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100);

    statToday.textContent = dueToday;
    statOverdue.textContent = overdue;
    statOverdue.classList.toggle("is-alert", overdue > 0);
    statLeft.textContent = left;
    statProgressText.textContent = percent + "%";
    statProgressBar.style.width = percent + "%";
    statProgress.setAttribute("aria-valuenow", String(percent));
}

// The life areas in the sidebar: how many open tasks each has, and which is chosen.
function updateAreas() {
    areaLinks.forEach(function (link) {
        const category = link.dataset.category;
        const open = tasks.filter(function (task) {
            return !task.done && task.category === category;
        }).length;
        link.querySelector(".area-count").textContent = open;

        const isActive = currentView === "all" && currentCategory === category;
        link.classList.toggle("active", isActive);
        link.setAttribute("aria-pressed", String(isActive));
    });
}

function updateEmptyMessage(visibleTasks) {
    if (visibleTasks.length > 0) {
        emptyMessage.hidden = true;
        return;
    }
    emptyMessage.hidden = false;

    if (currentView === "today") {
        emptyMessage.textContent = "لا شيء مستحق اليوم. يوم هادئ وخطوات ثابتة.";
    } else if (currentView === "calendar") {
        emptyMessage.textContent = "لا مهام في هذا اليوم. أضف مهمة من الأعلى، وتاريخها مضبوط بالفعل.";
    } else if (tasks.length === 0) {
        emptyMessage.textContent = "لا توجد مهام بعد. أضف أول خطوة من الأعلى!";
    } else {
        emptyMessage.textContent = "لا توجد مهام تطابق البحث أو التصفية.";
    }
}

// Makes one small label ("badge"). An optional icon goes before the words.
function createBadge(text, className, iconName) {
    const badge = document.createElement("span");
    badge.className = "badge " + className;
    if (iconName) {
        badge.appendChild(createIcon(iconName));
    }
    badge.appendChild(document.createTextNode(text));
    return badge;
}

// Builds ONE <li> for ONE task:
// [checkbox] [text + details] [تعديل] [حذف]
function createTaskElement(task) {
    const li = document.createElement("li");
    li.className = "task priority-" + task.priority;
    if (task.done) li.classList.add("done");
    if (task.id === newTaskId) li.classList.add("task-enter");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.done;
    checkbox.setAttribute("aria-label", "تم الإنجاز: " + task.text);
    checkbox.addEventListener("change", function () {
        task.done = checkbox.checked;
        saveTasks();
        renderTasks();
    });

    const main = document.createElement("div");
    main.className = "task-main";

    // textContent (not innerHTML) so typed text can never be treated as code.
    const text = document.createElement("span");
    text.className = "task-text";
    text.textContent = task.text;

    const details = document.createElement("div");
    details.className = "task-details";
    details.appendChild(createBadge(CATEGORY_LABELS[task.category], "category-" + task.category.toLowerCase()));
    details.appendChild(createBadge(PRIORITY_LABELS[task.priority], "priority-badge"));

    if (task.dueDate) {
        const today = todayString();
        const timePart = task.dueTime ? " الساعة " + formatTime(task.dueTime) : "";
        let label = "مستحقة " + formatDate(task.dueDate) + timePart;
        let className = "due";

        if (!task.done && task.dueDate < today) {
            label = "متأخرة: " + formatDate(task.dueDate) + timePart;
            className = "due overdue";
        } else if (!task.done && task.dueDate === today) {
            label = "اليوم" + timePart;
            className = "due today";
        }
        details.appendChild(createBadge(label, className, "i-calendar"));
    }

    if (task.dueTime && !task.done && !task.notified) {
        details.appendChild(createBadge("تذكير مفعّل", "reminder", "i-bell"));
    }

    main.append(text, details);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "تعديل";
    editButton.className = "secondary";
    editButton.setAttribute("aria-label", "تعديل: " + task.text);
    editButton.addEventListener("click", function () {
        startEditing(text, task);
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "حذف";
    deleteButton.className = "danger";
    deleteButton.setAttribute("aria-label", "حذف: " + task.text);
    deleteButton.addEventListener("click", function () {
        deleteButton.disabled = true;
        li.classList.add("task-leave");
        setTimeout(function () {
            tasks = tasks.filter(function (t) { return t.id !== task.id; });
            saveTasks();
            renderTasks();
        }, 200);
    });

    const actions = document.createElement("div");
    actions.className = "task-actions";
    actions.append(editButton, deleteButton);

    li.append(checkbox, main, actions);
    return li;
}


// ---------- 7. The month calendar ----------

function renderCalendar() {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();

    calendarTitle.textContent = new Date(year, month, 1)
        .toLocaleDateString(LOCALE, { month: "long", year: "numeric" });

    const firstWeekday = new Date(year, month, 1).getDay();      // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = todayString();

    calendarGrid.innerHTML = "";

    for (let i = 0; i < firstWeekday; i++) {
        const blank = document.createElement("div");
        blank.className = "calendar-day empty";
        calendarGrid.appendChild(blank);
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const dateText = toDateString(new Date(year, month, day));
        const dayTasks = getTasksOn(dateText);

        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "calendar-day";
        if (dateText === today) cell.classList.add("is-today");
        if (dateText === selectedDate) cell.classList.add("is-selected");
        cell.setAttribute("aria-pressed", String(dateText === selectedDate));
        cell.setAttribute("aria-label", formatDate(dateText) + "، " + countTasks(dayTasks.length));

        const number = document.createElement("span");
        number.className = "day-number";
        number.textContent = day;
        cell.appendChild(number);

        const chips = document.createElement("div");
        chips.className = "day-chips";
        dayTasks.slice(0, 3).forEach(function (task) {
            const chip = document.createElement("span");
            chip.className = "chip category-" + task.category.toLowerCase();
            if (task.done) chip.classList.add("done");
            chip.textContent = task.text;
            chips.appendChild(chip);
        });
        if (dayTasks.length > 3) {
            const more = document.createElement("span");
            more.className = "chip more";
            more.textContent = "+" + (dayTasks.length - 3) + " أخرى";
            chips.appendChild(more);
        }
        cell.appendChild(chips);

        cell.addEventListener("click", function () {
            selectedDate = dateText;
            dueInput.value = dateText;
            renderTasks();
        });

        calendarGrid.appendChild(cell);
    }
}

prevMonthButton.addEventListener("click", function () {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
    renderTasks();
});
nextMonthButton.addEventListener("click", function () {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
    renderTasks();
});


// ---------- 8. Switching views ----------

function showView(view) {
    const wasCalendar = currentView === "calendar";
    currentView = view;
    saveSetting(VIEW_KEY, view);

    viewTabs.forEach(function (tab) {
        const isActive = tab.dataset.view === view;
        tab.classList.toggle("active", isActive);
        tab.setAttribute("aria-pressed", String(isActive));
    });

    // In Calendar view, the form's due date follows the selected day.
    // When you LEAVE the calendar, clear it, so a new task doesn't get that day by surprise.
    if (view === "calendar") {
        dueInput.value = selectedDate;
    } else if (wasCalendar) {
        dueInput.value = "";
    }

    renderTasks();
}

viewTabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
        showView(tab.dataset.view);
    });
});

// Life areas: click one to see only its tasks; click it again to see everything.
function setCategory(category) {
    currentCategory = category;
    categoryFilter.value = category; // keep the dropdown in step
}

areaLinks.forEach(function (link) {
    link.addEventListener("click", function () {
        const chosen = link.dataset.category;
        const alreadyChosen = currentView === "all" && currentCategory === chosen;
        setCategory(alreadyChosen ? "all" : chosen);
        showView("all");
    });
});

// The "إضافة" button in the phone's bottom bar: jump to the add box.
quickAddButton.addEventListener("click", function () {
    captureCard.scrollIntoView({ behavior: "smooth", block: "start" });
    taskInput.focus({ preventScroll: true });
});


// ---------- 9. Editing a task's text ----------
function startEditing(textElement, task) {
    const editInput = document.createElement("input");
    editInput.type = "text";
    editInput.className = "edit-input";
    editInput.value = task.text;
    editInput.setAttribute("aria-label", "تعديل المهمة");

    textElement.replaceWith(editInput);
    editInput.focus();

    let finished = false;

    function finishEditing(shouldSave) {
        if (finished) return;
        finished = true;

        const newText = editInput.value.trim();
        if (shouldSave && newText !== "") {
            task.text = newText;
            saveTasks();
        }
        renderTasks();
    }

    editInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") finishEditing(true);
        if (event.key === "Escape") finishEditing(false);
    });
    editInput.addEventListener("blur", function () {
        finishEditing(true);
    });
}


// ---------- 10. Adding a new task ----------
taskForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const text = taskInput.value.trim();
    if (text === "") return;

    let dueDate = dueInput.value;
    if (timeInput.value !== "" && dueDate === "") {
        dueDate = todayString();
    }

    const id = Date.now();
    newTaskId = id;

    tasks.push({
        id: id,
        text: text,
        done: false,
        category: categoryInput.value,
        priority: priorityInput.value,
        dueDate: dueDate,
        dueTime: timeInput.value,
        notified: false
    });

    saveTasks();
    renderTasks();

    taskInput.value = "";
    timeInput.value = "";
    dueInput.value = currentView === "calendar" ? selectedDate : "";
    taskInput.focus();
});


// ---------- 11. Search and filters (All Tasks view) ----------

searchInput.addEventListener("input", function () {
    searchText = searchInput.value.trim().toLowerCase();
    renderTasks();
});

categoryFilter.addEventListener("change", function () {
    setCategory(categoryFilter.value);
    renderTasks();
});

filterButtons.forEach(function (button) {
    button.addEventListener("click", function () {
        currentStatus = button.dataset.status;
        filterButtons.forEach(function (b) {
            const isActive = b === button;
            b.classList.toggle("active", isActive);
            b.setAttribute("aria-pressed", String(isActive));
        });
        renderTasks();
    });
});


// ---------- 12. Reminders ----------

function showToast(message, iconName) {
    const toast = document.createElement("div");
    toast.className = "toast";

    if (iconName) toast.appendChild(createIcon(iconName));

    const text = document.createElement("span");
    text.textContent = message;

    const close = document.createElement("button");
    close.type = "button";
    close.className = "toast-close";
    close.setAttribute("aria-label", "إغلاق");
    close.appendChild(createIcon("i-close"));
    close.addEventListener("click", function () { toast.remove(); });

    toast.append(text, close);
    toastArea.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 10000);
}

function showSystemNotification(task) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;

    const title = "تذكير من أيّل";
    const options = { body: task.text, icon: "icon-192.png", tag: "myday-" + task.id, lang: "ar", dir: "rtl" };
    try {
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
            navigator.serviceWorker.ready.then(function (registration) {
                registration.showNotification(title, options);
            });
        } else {
            new Notification(title, options);
        }
    } catch (error) {
        console.warn("Could not show notification:", error);
    }
}

function checkReminders() {
    const now = new Date();
    let changed = false;

    tasks.forEach(function (task) {
        if (task.done || task.notified || !task.dueDate || !task.dueTime) return;

        if (reminderMoment(task) <= now) {
            task.notified = true;
            changed = true;
            showToast("تذكير: " + task.text, "i-bell");
            showSystemNotification(task);
        }
    });

    if (changed) {
        saveTasks();
        renderTasks();
    }
}

function updateNotifyButton() {
    notifyButton.hidden = !("Notification" in window) || Notification.permission !== "default";
}

notifyButton.addEventListener("click", function () {
    Notification.requestPermission().then(function (answer) {
        updateNotifyButton();
        if (answer === "granted") {
            showToast("تم تفعيل التذكيرات. سيصلك إشعار عند موعد المهمة.", "i-bell");
        } else {
            showToast("ستظهر التذكيرات داخل التطبيق فقط.", "i-bell");
        }
    });
});


// ---------- 13. Dark mode ----------
// style.css shows the moon or the sun icon by itself; here we only update the label.
function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const label = theme === "dark" ? "التبديل إلى الوضع النهاري" : "التبديل إلى الوضع الليلي";
    themeToggle.setAttribute("aria-label", label);
    themeToggle.setAttribute("title", label);
}

function getStartingTheme() {
    const saved = loadSetting(THEME_KEY, "");
    if (saved === "dark" || saved === "light") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

themeToggle.addEventListener("click", function () {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    saveSetting(THEME_KEY, next);
});


// ---------- 14. Greeting with today's date ----------
function showGreeting() {
    const now = new Date();
    const hour = now.getHours();

    let greeting = "مساء الخير";
    if (hour < 12) {
        greeting = "صباح الخير";
    } else if (hour < 18) {
        greeting = "نهارك سعيد";
    }

    greetingTitle.textContent = greeting;
    todayLine.textContent = now.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}


// ---------- 15. Install as an app (PWA) ----------
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(function (error) {
        console.warn("Service worker failed:", error);
    });
}


// ---------- 16. Start the app ----------
applyTheme(getStartingTheme());
showGreeting();
updateNotifyButton();
showView(currentView);
checkReminders();

setInterval(checkReminders, 30000);
document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
        showGreeting(); // the day may have changed while the app was in the background
        checkReminders();
        renderTasks();
    }
});
