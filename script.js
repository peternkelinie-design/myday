/*
  script.js — controls what MYDAY DOES.

  The big idea:
    1. We keep all tasks in a JavaScript list (an "array") called `tasks`.
    2. Whenever something changes, we SAVE that list and REDRAW the page from it.
  The array is the "truth"; the page is just a picture of it.

  Stage 3 added: category, priority, due date, search and filters.
  Stage 4 added: dark mode, a greeting, and animations.
  Stage 5 added: Today and Calendar views, reminders, and "install as an app".
*/


// ---------- 1. Find the parts of the page we need ----------
// document.getElementById("x") finds the HTML element that has id="x".
const taskForm = document.getElementById("task-form");
const taskInput = document.getElementById("task-input");
const categoryInput = document.getElementById("category-input");
const priorityInput = document.getElementById("priority-input");
const dueInput = document.getElementById("due-input");
const timeInput = document.getElementById("time-input");

const toolbar = document.getElementById("toolbar");
const searchInput = document.getElementById("search-input");
const categoryFilter = document.getElementById("category-filter");
const filterButtons = document.querySelectorAll(".filter-btn"); // ALL elements with that class

const viewTabs = document.querySelectorAll(".view-tab");
const todayCount = document.getElementById("today-count");
const tasksHeading = document.getElementById("tasks-heading");

const calendar = document.getElementById("calendar");
const calendarTitle = document.getElementById("calendar-title");
const calendarGrid = document.getElementById("calendar-grid");
const prevMonthButton = document.getElementById("prev-month");
const nextMonthButton = document.getElementById("next-month");

const taskCounter = document.getElementById("task-counter");
const taskList = document.getElementById("task-list");
const emptyMessage = document.getElementById("empty-message");

const themeToggle = document.getElementById("theme-toggle");
const notifyButton = document.getElementById("notify-btn");
const todayLine = document.getElementById("today-line");
const toastArea = document.getElementById("toast-area");

// The names we save things under in the browser's storage.
const STORAGE_KEY = "myday-tasks";
const THEME_KEY = "myday-theme";
const VIEW_KEY = "myday-view";

// Words to show for each priority value.
const PRIORITY_LABELS = { high: "High", medium: "Medium", low: "Low" };


// ---------- 2. The app's "state" (what we remember while the page is open) ----------
// Each task is an "object" that looks like:
// { id: 1712345678, text: "Buy milk", done: false, category: "Home",
//   priority: "medium", dueDate: "2026-12-06", dueTime: "15:30", notified: false }
let tasks = loadTasks();

// What the filters are currently set to (All Tasks view).
let currentStatus = "all";    // "all", "active" or "completed"
let currentCategory = "all";  // "all" or a category name
let searchText = "";

// Which view is showing: "all", "today" or "calendar".
let currentView = loadSetting(VIEW_KEY, "all");
if (!["all", "today", "calendar"].includes(currentView)) {
    currentView = "all"; // safety: ignore anything strange that was saved
}

// Calendar view: which month is showing, and which day is selected.
let calendarMonth = new Date();      // any day inside the month we show
let selectedDate = todayString();    // e.g. "2026-12-05"

// The id of the task that was JUST added, so only that one plays the
// "slide in" animation (not every task each time we redraw).
let newTaskId = null;


// ---------- 3. Saving and loading ----------

// localStorage can only store TEXT, so we turn the array into text with JSON.stringify.
function saveTasks() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (error) {
        console.warn("Could not save tasks:", error);
    }
}

// When loading, we turn the text back into an array with JSON.parse.
// "try / catch" means: try this, and if anything goes wrong, don't crash, use [] instead.
function loadTasks() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        const list = saved ? JSON.parse(saved) : [];

        // Tasks saved in older stages don't have every detail yet,
        // so we give them sensible defaults. ("||" means "or use this if empty")
        return list.map(function (task) {
            return {
                id: task.id,
                text: task.text,
                done: task.done,
                category: task.category || "Personal",
                priority: task.priority || "medium",
                dueDate: task.dueDate || "",
                dueTime: task.dueTime || "",
                notified: task.notified || false
            };
        });
    } catch (error) {
        return [];
    }
}

// Small helpers to save / load one simple setting (like the theme or the view).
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


// ---------- 4. Date and time helpers ----------

// Turns a Date into text like "2026-12-05" (the same format the date picker uses).
// Because this format goes year-month-day, we can compare two dates as plain text.
function toDateString(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0"); // months count from 0!
    const day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
}

function todayString() {
    return toDateString(new Date());
}

// Turns "2026-12-06" into a real Date object.
function parseDate(dateText) {
    const parts = dateText.split("-"); // ["2026", "12", "06"]
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

// Turns "2026-12-06" into something friendly like "Sun, Dec 6".
function formatDate(dateText) {
    return parseDate(dateText).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

// Turns "15:30" into something friendly like "3:30 PM".
function formatTime(timeText) {
    const parts = timeText.split(":");
    const date = new Date(2000, 0, 1, Number(parts[0]), Number(parts[1]));
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

// The exact moment a task's reminder should go off.
function reminderMoment(task) {
    const date = parseDate(task.dueDate);
    const parts = task.dueTime.split(":");
    date.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
    return date;
}

// Sorts tasks by due date, then time. Tasks without a date go last.
function byDueDate(a, b) {
    const aKey = (a.dueDate || "9999-99-99") + (a.dueTime || "99:99");
    const bKey = (b.dueDate || "9999-99-99") + (b.dueTime || "99:99");
    return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
}


// ---------- 5. Choosing which tasks to show ----------

// All Tasks view: only the tasks that match the search box and both filters.
function getFilteredTasks() {
    return tasks.filter(function (task) {
        if (currentStatus === "active" && task.done) return false;
        if (currentStatus === "completed" && !task.done) return false;
        if (currentCategory !== "all" && task.category !== currentCategory) return false;
        if (searchText !== "" && !task.text.toLowerCase().includes(searchText)) return false;
        return true; // passed every test, so show it
    });
}

// Today view: unfinished tasks that are due today or already late.
function getTodayTasks() {
    const today = todayString();
    return tasks
        .filter(function (task) {
            return !task.done && task.dueDate !== "" && task.dueDate <= today;
        })
        .sort(byDueDate);
}

// Calendar view: every task on the selected day.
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

// Clears the list and builds it again from the `tasks` array.
function renderTasks() {
    // Show or hide the parts that belong to each view
    toolbar.hidden = currentView !== "all";
    calendar.hidden = currentView !== "calendar";

    if (currentView === "all") {
        tasksHeading.textContent = "My Tasks";
    } else if (currentView === "today") {
        tasksHeading.textContent = "Today";
    } else {
        tasksHeading.textContent = "Tasks on " + formatDate(selectedDate);
        renderCalendar();
    }

    const visibleTasks = getVisibleTasks();

    taskList.innerHTML = "";
    visibleTasks.forEach(function (task) {
        taskList.appendChild(createTaskElement(task));
    });
    newTaskId = null; // the new task has had its animation now

    updateCounter(visibleTasks);
    updateTodayCount();
    updateEmptyMessage(visibleTasks);
}

// The small line above the list, e.g. "3 tasks left".
function updateCounter(visibleTasks) {
    if (currentView === "today") {
        const n = visibleTasks.length;
        taskCounter.textContent = n === 0 ? "" : n + (n === 1 ? " task" : " tasks") + " due today or overdue";
        return;
    }
    if (currentView === "calendar") {
        taskCounter.textContent = "";
        return;
    }

    // All Tasks view: count unfinished tasks out of ALL tasks
    const left = tasks.filter(function (task) { return !task.done; }).length;
    if (tasks.length === 0) {
        taskCounter.textContent = "";
    } else if (left === 0) {
        taskCounter.textContent = "All done! Great job.";
    } else if (left === 1) {
        taskCounter.textContent = "1 task left";
    } else {
        taskCounter.textContent = left + " tasks left";
    }
}

// The little number bubble on the "Today" tab.
function updateTodayCount() {
    const n = getTodayTasks().length;
    todayCount.textContent = n;
    todayCount.hidden = n === 0;
}

// Choose the right "nothing to show" message.
function updateEmptyMessage(visibleTasks) {
    if (visibleTasks.length > 0) {
        emptyMessage.hidden = true;
        return;
    }
    emptyMessage.hidden = false;

    if (currentView === "today") {
        emptyMessage.textContent = "Nothing due today. Enjoy your day!";
    } else if (currentView === "calendar") {
        emptyMessage.textContent = "No tasks on this day. Add one above: the due date is already set.";
    } else if (tasks.length === 0) {
        emptyMessage.textContent = "No tasks yet. Add your first one above!";
    } else {
        emptyMessage.textContent = "No tasks match your search or filters.";
    }
}

// Makes one small colored label ("badge"), e.g. the category or priority.
function createBadge(text, className) {
    const badge = document.createElement("span");
    badge.className = "badge " + className;
    badge.textContent = text;
    return badge;
}

// Builds ONE <li> for ONE task:
// [checkbox] [text + details] [Edit] [Delete]
function createTaskElement(task) {
    const li = document.createElement("li");
    li.className = "task priority-" + task.priority; // e.g. "task priority-high"
    if (task.done) {
        li.classList.add("done"); // the CSS uses this to cross the text out
    }
    if (task.id === newTaskId) {
        li.classList.add("task-enter"); // the CSS uses this to slide it in
    }

    // Checkbox: mark the task as done / not done
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.done;
    checkbox.setAttribute("aria-label", "Mark as done");
    checkbox.addEventListener("change", function () {
        task.done = checkbox.checked;
        saveTasks();
        renderTasks();
    });

    // The middle part: the text on top, the details underneath
    const main = document.createElement("div");
    main.className = "task-main";

    // We use textContent (not innerHTML) so typed text is
    // always shown as plain text and can never be treated as code.
    const text = document.createElement("span");
    text.className = "task-text";
    text.textContent = task.text;

    const details = document.createElement("div");
    details.className = "task-details";
    details.appendChild(createBadge(task.category, "category-" + task.category.toLowerCase()));
    details.appendChild(createBadge(PRIORITY_LABELS[task.priority], "priority-badge"));

    // The due date (and time), with a warning when it is today or late
    if (task.dueDate) {
        const today = todayString();
        const timePart = task.dueTime ? " at " + formatTime(task.dueTime) : "";
        let label = "Due " + formatDate(task.dueDate) + timePart;
        let className = "due";

        if (!task.done && task.dueDate < today) {
            label = "Overdue: " + formatDate(task.dueDate) + timePart;
            className = "due overdue";
        } else if (!task.done && task.dueDate === today) {
            label = "Due today" + timePart;
            className = "due today";
        }
        details.appendChild(createBadge(label, className));
    }

    // A bell shows that this task has a reminder still waiting
    if (task.dueTime && !task.done && !task.notified) {
        details.appendChild(createBadge("🔔 Reminder set", "reminder"));
    }

    main.append(text, details);

    // Edit button. The aria-label tells screen-reader users WHICH task it edits.
    const editButton = document.createElement("button");
    editButton.textContent = "Edit";
    editButton.className = "secondary";
    editButton.setAttribute("aria-label", "Edit: " + task.text);
    editButton.addEventListener("click", function () {
        startEditing(text, task);
    });

    // Delete button: fade the card out first, THEN remove the task.
    const deleteButton = document.createElement("button");
    deleteButton.textContent = "Delete";
    deleteButton.className = "danger";
    deleteButton.setAttribute("aria-label", "Delete: " + task.text);
    deleteButton.addEventListener("click", function () {
        deleteButton.disabled = true;     // stop double-clicks
        li.classList.add("task-leave");   // the CSS fades it out

        // setTimeout = "wait, then do this". 200 milliseconds = 0.2 seconds,
        // the same length as the fade-out animation in style.css.
        setTimeout(function () {
            // Keep every task EXCEPT this one
            tasks = tasks.filter(function (t) {
                return t.id !== task.id;
            });
            saveTasks();
            renderTasks();
        }, 200);
    });

    // Group the two buttons together, so on phones they can move under the text.
    const actions = document.createElement("div");
    actions.className = "task-actions";
    actions.append(editButton, deleteButton);

    li.append(checkbox, main, actions);
    return li;
}


// ---------- 7. The month calendar ----------

function renderCalendar() {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth(); // 0 = January

    calendarTitle.textContent = new Date(year, month, 1)
        .toLocaleDateString(undefined, { month: "long", year: "numeric" });

    const firstWeekday = new Date(year, month, 1).getDay();      // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();  // "day 0 of next month" = last day of this month
    const today = todayString();

    calendarGrid.innerHTML = "";

    // Empty boxes before day 1, so day 1 lands under the right weekday
    for (let i = 0; i < firstWeekday; i++) {
        const blank = document.createElement("div");
        blank.className = "calendar-day empty";
        calendarGrid.appendChild(blank);
    }

    // One button per day
    for (let day = 1; day <= daysInMonth; day++) {
        const dateText = toDateString(new Date(year, month, day));
        const dayTasks = getTasksOn(dateText);

        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "calendar-day";
        if (dateText === today) cell.classList.add("is-today");
        if (dateText === selectedDate) cell.classList.add("is-selected");
        cell.setAttribute("aria-pressed", String(dateText === selectedDate));
        cell.setAttribute("aria-label", formatDate(dateText) + ", " + dayTasks.length + (dayTasks.length === 1 ? " task" : " tasks"));

        const number = document.createElement("span");
        number.className = "day-number";
        number.textContent = day;
        cell.appendChild(number);

        // Up to 3 little colored "chips" for the tasks on this day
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
            more.textContent = "+" + (dayTasks.length - 3) + " more";
            chips.appendChild(more);
        }
        cell.appendChild(chips);

        // Clicking a day selects it, and sets the form's due date to that day
        cell.addEventListener("click", function () {
            selectedDate = dateText;
            dueInput.value = dateText;
            renderTasks();
        });

        calendarGrid.appendChild(cell);
    }
}

// The ‹ and › buttons move one month back or forward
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

    // Highlight only the chosen tab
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


// ---------- 9. Editing a task's text ----------
// Swaps the text for a text box. Enter (or clicking away) saves; Escape cancels.
function startEditing(textElement, task) {
    const editInput = document.createElement("input");
    editInput.type = "text";
    editInput.className = "edit-input";
    editInput.value = task.text;
    editInput.setAttribute("aria-label", "Edit task");

    textElement.replaceWith(editInput);
    editInput.focus();

    let finished = false; // makes sure we only finish once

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
// Runs when you click "Add Task" OR press Enter in the text box.
taskForm.addEventListener("submit", function (event) {
    event.preventDefault(); // stop the browser from reloading the page

    const text = taskInput.value.trim(); // trim() removes extra spaces
    if (text === "") return;             // ignore empty tasks

    // A reminder time with no date means "today at that time"
    let dueDate = dueInput.value;
    if (timeInput.value !== "" && dueDate === "") {
        dueDate = todayString();
    }

    const id = Date.now(); // the current time in milliseconds: a simple unique number
    newTaskId = id;        // so this task plays the "slide in" animation

    tasks.push({
        id: id,
        text: text,
        done: false,
        category: categoryInput.value,
        priority: priorityInput.value,
        dueDate: dueDate,           // "" if no date was picked
        dueTime: timeInput.value,   // "" if no time was picked
        notified: false
    });

    saveTasks();
    renderTasks();

    // Get the form ready for the next task.
    // (Category and priority stay, in case you add several similar tasks.)
    taskInput.value = "";
    timeInput.value = "";
    dueInput.value = currentView === "calendar" ? selectedDate : "";
    taskInput.focus();
});


// ---------- 11. Search and filters (All Tasks view) ----------

// "input" fires on every key you type, so results update instantly.
searchInput.addEventListener("input", function () {
    searchText = searchInput.value.trim().toLowerCase();
    renderTasks();
});

categoryFilter.addEventListener("change", function () {
    currentCategory = categoryFilter.value;
    renderTasks();
});

// The All / Active / Completed buttons
filterButtons.forEach(function (button) {
    button.addEventListener("click", function () {
        currentStatus = button.dataset.status; // reads data-status="..."

        // Highlight only the button that was clicked
        filterButtons.forEach(function (b) {
            const isActive = b === button;
            b.classList.toggle("active", isActive);
            b.setAttribute("aria-pressed", String(isActive));
        });

        renderTasks();
    });
});


// ---------- 12. Reminders ----------

// A small pop-up message inside the page (a "toast"). It closes by itself after 10 seconds.
function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";

    const text = document.createElement("span");
    text.textContent = message;

    const close = document.createElement("button");
    close.type = "button";
    close.className = "toast-close";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", function () { toast.remove(); });

    toast.append(text, close);
    toastArea.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 10000);
}

// A real notification from your computer or phone (only if you allowed it).
function showSystemNotification(task) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;

    const options = { body: task.text, icon: "icon.svg", tag: "myday-" + task.id };
    try {
        // When MYDAY runs as an installed app, the service worker shows it (needed on phones).
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
            navigator.serviceWorker.ready.then(function (registration) {
                registration.showNotification("MYDAY reminder", options);
            });
        } else {
            new Notification("MYDAY reminder", options);
        }
    } catch (error) {
        console.warn("Could not show notification:", error);
    }
}

// Looks for tasks whose reminder time has arrived.
function checkReminders() {
    const now = new Date();
    let changed = false;

    tasks.forEach(function (task) {
        if (task.done || task.notified || !task.dueDate || !task.dueTime) return;

        if (reminderMoment(task) <= now) {
            task.notified = true; // so we only remind once
            changed = true;
            showToast("⏰ Reminder: " + task.text);
            showSystemNotification(task);
        }
    });

    if (changed) {
        saveTasks();
        renderTasks();
    }
}

// The 🔔 button: shown only while the browser hasn't been asked yet.
function updateNotifyButton() {
    notifyButton.hidden = !("Notification" in window) || Notification.permission !== "default";
}

notifyButton.addEventListener("click", function () {
    Notification.requestPermission().then(function (answer) {
        updateNotifyButton();
        if (answer === "granted") {
            showToast("Reminders are on. You'll get a notification when a task is due.");
        } else {
            showToast("Reminders will only show inside this page.");
        }
    });
});


// ---------- 13. Dark mode ----------
// We put data-theme="dark" or "light" on the <html> element.
// style.css then picks the matching set of colors.

function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);

    // The button shows what you will switch TO: a sun in dark mode, a moon in light mode.
    if (theme === "dark") {
        themeToggle.textContent = "☀️";
        themeToggle.setAttribute("aria-label", "Switch to light mode");
    } else {
        themeToggle.textContent = "🌙";
        themeToggle.setAttribute("aria-label", "Switch to dark mode");
    }
}

// Which theme to start with: your saved choice, or else your computer's setting.
function getStartingTheme() {
    const saved = loadSetting(THEME_KEY, "");
    if (saved === "dark" || saved === "light") return saved;

    const computerPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    return computerPrefersDark ? "dark" : "light";
}

themeToggle.addEventListener("click", function () {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    saveSetting(THEME_KEY, next);
});


// ---------- 14. Greeting with today's date ----------
// e.g. "Good evening · Saturday, December 5"
function showGreeting() {
    const now = new Date();
    const hour = now.getHours(); // 0 to 23

    let greeting = "Good evening";
    if (hour < 12) {
        greeting = "Good morning";
    } else if (hour < 18) {
        greeting = "Good afternoon";
    }

    const dateText = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    todayLine.textContent = greeting + " · " + dateText;
}


// ---------- 15. Install as an app (PWA) ----------
// A "service worker" is a small helper script (sw.js) that the browser keeps
// running in the background. It saves copies of our files so MYDAY opens
// even without internet. It only works when the page is opened from a web
// address (http:// or https://), not by double-clicking the file.
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(function (error) {
        console.warn("Service worker failed:", error);
    });
}


// ---------- 16. Start the app ----------
applyTheme(getStartingTheme());
showGreeting();
updateNotifyButton();
showView(currentView);   // draws the page in the last view you used
checkReminders();        // any reminders that came due while the page was closed

// Check for reminders every 30 seconds, and as soon as you come back to the page.
setInterval(checkReminders, 30000);
document.addEventListener("visibilitychange", function () {
    if (!document.hidden) checkReminders();
});
