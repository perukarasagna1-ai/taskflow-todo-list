const STORAGE_KEY = 'taskflow_tasks_v1';
const THEME_KEY = 'taskflow_theme_v1';
const PRIORITY_RANK = { high: 3, medium: 2, low: 1 };

const SAMPLE_TASKS = [
  {
    id: crypto.randomUUID ? crypto.randomUUID() : `t-${Date.now()}-1`,
    title: 'Finalize sprint priorities & morning standup notes',
    priority: 'high',
    category: 'Work',
    dueDate: new Date().toISOString().slice(0, 10),
    notes: 'Highlight blockers and API deployment timeline.',
    completed: false,
    createdAt: Date.now() - 3600000 * 3,
  },
  {
    id: crypto.randomUUID ? crypto.randomUUID() : `t-${Date.now()}-2`,
    title: 'Practice 2 algorithm problems (Trees & DP)',
    priority: 'medium',
    category: 'Study',
    dueDate: new Date().toISOString().slice(0, 10),
    notes: 'Focus on time/space complexity explanations.',
    completed: false,
    createdAt: Date.now() - 3600000 * 2,
  },
  {
    id: crypto.randomUUID ? crypto.randomUUID() : `t-${Date.now()}-3`,
    title: '30-minute evening walk & hydration check',
    priority: 'low',
    category: 'Health',
    dueDate: '',
    notes: '',
    completed: true,
    createdAt: Date.now() - 3600000,
  },
];

// State
let tasks = loadTasks();
let filters = {
  status: 'all',
  priority: 'all',
  category: 'all',
  search: '',
  sort: 'priority',
};
let lastDeleted = null;
let toastTimer = null;

// Elements
const els = {
  todayDateLabel: document.getElementById('today-date-label'),
  themeToggle: document.getElementById('theme-toggle'),
  themeIcon: document.getElementById('theme-icon'),
  exportBtn: document.getElementById('export-btn'),
  importInput: document.getElementById('import-input'),

  statTotal: document.getElementById('stat-total'),
  statActive: document.getElementById('stat-active'),
  statCompleted: document.getElementById('stat-completed'),
  statHigh: document.getElementById('stat-high'),
  progressPercent: document.getElementById('progress-percent'),
  progressFill: document.getElementById('progress-fill'),
  progressTrack: document.getElementById('progress-track'),

  taskForm: document.getElementById('task-form'),
  titleInput: document.getElementById('task-title-input'),
  priorityInput: document.getElementById('task-priority-input'),
  categoryInput: document.getElementById('task-category-input'),
  dueInput: document.getElementById('task-due-input'),
  notesInput: document.getElementById('task-notes-input'),
  formError: document.getElementById('form-error'),

  statusTabs: document.querySelectorAll('.pill-tab'),
  priorityChips: document.querySelectorAll('.chip-btn'),
  categoryFilter: document.getElementById('category-filter'),
  searchInput: document.getElementById('search-input'),
  sortSelect: document.getElementById('sort-select'),
  clearCompletedBtn: document.getElementById('clear-completed-btn'),

  countAll: document.getElementById('count-all'),
  countActive: document.getElementById('count-active'),
  countCompleted: document.getElementById('count-completed'),

  taskList: document.getElementById('task-list'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDesc: document.getElementById('empty-desc'),
  loadSamplesBtn: document.getElementById('load-samples-btn'),
  resetFiltersBtn: document.getElementById('reset-filters-btn'),
  storageStatus: document.getElementById('storage-status'),

  editModal: document.getElementById('edit-modal'),
  editForm: document.getElementById('edit-form'),
  editTaskId: document.getElementById('edit-task-id'),
  editTitle: document.getElementById('edit-title'),
  editPriority: document.getElementById('edit-priority'),
  editCategory: document.getElementById('edit-category'),
  editDue: document.getElementById('edit-due'),
  editNotes: document.getElementById('edit-notes'),
  editError: document.getElementById('edit-error'),
  closeEditModalBtn: document.getElementById('close-edit-modal'),
  cancelEditBtn: document.getElementById('cancel-edit-btn'),

  toast: document.getElementById('toast'),
  toastMessage: document.getElementById('toast-message'),
  toastUndoBtn: document.getElementById('toast-undo-btn'),
};

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    els.storageStatus.textContent = `Saved (${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })})`;
  } catch {
    els.storageStatus.textContent = 'LocalStorage unavailable';
  }
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const theme = saved === 'light' ? 'light' : 'dark';
  applyTheme(theme);
}

function applyTheme(theme) {
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
  els.themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(THEME_KEY, theme);
}

function formatDueBadge(dueDate, completed) {
  if (!dueDate) return null;
  const todayStr = new Date().toISOString().slice(0, 10);
  if (dueDate === todayStr) return { label: 'Due Today', overdue: false };
  const isOverdue = !completed && dueDate < todayStr;
  const formatted = new Date(`${dueDate}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  return {
    label: isOverdue ? `Overdue (${formatted})` : `Due ${formatted}`,
    overdue: isOverdue,
  };
}

function getVisibleTasks() {
  const q = filters.search.trim().toLowerCase();
  const filtered = tasks.filter((task) => {
    if (filters.status === 'active' && task.completed) return false;
    if (filters.status === 'completed' && !task.completed) return false;
    if (filters.priority !== 'all' && task.priority !== filters.priority) return false;
    if (filters.category !== 'all' && task.category !== filters.category) return false;
    if (q) {
      const hay = `${task.title} ${task.notes || ''} ${task.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (filters.sort === 'priority') {
      const diff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
      if (diff !== 0) return diff;
      return b.createdAt - a.createdAt;
    }
    if (filters.sort === 'due') {
      if (!a.dueDate && !b.dueDate) return b.createdAt - a.createdAt;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    }
    if (filters.sort === 'alpha') {
      return a.title.localeCompare(b.title);
    }
    return b.createdAt - a.createdAt;
  });
}

function updateStats() {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  const active = total - completed;
  const highActive = tasks.filter((t) => !t.completed && t.priority === 'high').length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  els.statTotal.textContent = String(total);
  els.statActive.textContent = String(active);
  els.statCompleted.textContent = String(completed);
  els.statHigh.textContent = String(highActive);

  els.countAll.textContent = String(total);
  els.countActive.textContent = String(active);
  els.countCompleted.textContent = String(completed);

  els.progressPercent.textContent = `${pct}%`;
  els.progressFill.style.width = `${pct}%`;
  els.progressTrack.setAttribute('aria-valuenow', String(pct));

  els.clearCompletedBtn.disabled = completed === 0;
}

function renderTasks() {
  updateStats();
  const visible = getVisibleTasks();
  els.taskList.innerHTML = '';

  const hasFilters =
    filters.status !== 'all' ||
    filters.priority !== 'all' ||
    filters.category !== 'all' ||
    filters.search.trim() !== '';

  if (visible.length === 0) {
    els.emptyState.hidden = false;
    if (tasks.length === 0) {
      els.emptyTitle.textContent = 'Your task list is clear';
      els.emptyDesc.textContent = 'Add your first daily task above, or load sample tasks to test everything.';
      els.loadSamplesBtn.hidden = false;
      els.resetFiltersBtn.hidden = true;
    } else {
      els.emptyTitle.textContent = 'No tasks match your filters';
      els.emptyDesc.textContent = 'Try adjusting your status, priority, category, or search term.';
      els.loadSamplesBtn.hidden = true;
      els.resetFiltersBtn.hidden = !hasFilters;
    }
    return;
  }

  els.emptyState.hidden = true;
  const fragment = document.createDocumentFragment();

  for (const task of visible) {
    const li = document.createElement('li');
    li.className = `task-item priority-${task.priority} ${task.completed ? 'completed' : ''}`;
    li.dataset.id = task.id;

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'task-check';
    checkBtn.setAttribute('aria-label', task.completed ? `Mark "${task.title}" as active` : `Mark "${task.title}" as completed`);
    checkBtn.textContent = task.completed ? '✓' : '';
    checkBtn.addEventListener('click', () => toggleComplete(task.id));

    const body = document.createElement('div');
    body.className = 'task-body';

    const titleRow = document.createElement('div');
    titleRow.className = 'task-title-row';

    const titleEl = document.createElement('h3');
    titleEl.className = 'task-title';
    titleEl.textContent = task.title;
    titleRow.appendChild(titleEl);
    body.appendChild(titleRow);

    if (task.notes) {
      const notesEl = document.createElement('p');
      notesEl.className = 'task-notes';
      notesEl.textContent = task.notes;
      body.appendChild(notesEl);
    }

    const badges = document.createElement('div');
    badges.className = 'task-badges';

    const priorityBadge = document.createElement('span');
    priorityBadge.className = `badge badge-${task.priority}`;
    priorityBadge.textContent = `${task.priority.toUpperCase()} PRIORITY`;
    badges.appendChild(priorityBadge);

    const catBadge = document.createElement('span');
    catBadge.className = 'badge badge-cat';
    catBadge.textContent = task.category;
    badges.appendChild(catBadge);

    const dueInfo = formatDueBadge(task.dueDate, task.completed);
    if (dueInfo) {
      const dueBadge = document.createElement('span');
      dueBadge.className = `badge ${dueInfo.overdue ? 'badge-overdue' : 'badge-due'}`;
      dueBadge.textContent = dueInfo.label;
      badges.appendChild(dueBadge);
    }

    body.appendChild(badges);

    const actions = document.createElement('div');
    actions.className = 'task-actions';

    const prioritySelect = document.createElement('select');
    prioritySelect.className = 'priority-quick-select';
    prioritySelect.setAttribute('aria-label', `Change priority for ${task.title}`);
    for (const level of ['high', 'medium', 'low']) {
      const opt = document.createElement('option');
      opt.value = level;
      opt.textContent = level.charAt(0).toUpperCase() + level.slice(1);
      if (task.priority === level) opt.selected = true;
      prioritySelect.appendChild(opt);
    }
    prioritySelect.addEventListener('change', (e) => updatePriority(task.id, e.target.value));

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'action-btn';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => openEditModal(task.id));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'action-btn delete';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => deleteTask(task.id));

    actions.append(prioritySelect, editBtn, deleteBtn);
    li.append(checkBtn, body, actions);
    fragment.appendChild(li);
  }

  els.taskList.appendChild(fragment);
}

function addTask(e) {
  e.preventDefault();
  const title = els.titleInput.value.trim();
  if (title.length < 2) {
    els.formError.textContent = 'Please enter a task title (at least 2 characters).';
    els.formError.hidden = false;
    els.titleInput.focus();
    return;
  }

  els.formError.hidden = true;
  const newTask = {
    id: generateId(),
    title,
    priority: els.priorityInput.value,
    category: els.categoryInput.value,
    dueDate: els.dueInput.value,
    notes: els.notesInput.value.trim(),
    completed: false,
    createdAt: Date.now(),
  };

  tasks.unshift(newTask);
  saveTasks();
  renderTasks();

  els.titleInput.value = '';
  els.notesInput.value = '';
  els.titleInput.focus();
  showToast('Task added');
}

function toggleComplete(id) {
  tasks = tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));
  saveTasks();
  renderTasks();
}

function updatePriority(id, nextPriority) {
  tasks = tasks.map((t) => (t.id === id ? { ...t, priority: nextPriority } : t));
  saveTasks();
  renderTasks();
  showToast(`Priority set to ${nextPriority}`);
}

function deleteTask(id) {
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) return;
  const removed = tasks[index];
  lastDeleted = { task: removed, index };
  tasks.splice(index, 1);
  saveTasks();
  renderTasks();
  showToast(`Deleted "${removed.title}"`, true);
}

function undoDelete() {
  if (!lastDeleted) return;
  const { task, index } = lastDeleted;
  tasks.splice(Math.min(index, tasks.length), 0, task);
  lastDeleted = null;
  saveTasks();
  renderTasks();
  hideToast();
}

function clearCompleted() {
  const completedCount = tasks.filter((t) => t.completed).length;
  if (completedCount === 0) return;
  tasks = tasks.filter((t) => !t.completed);
  saveTasks();
  renderTasks();
  showToast(`Cleared ${completedCount} completed task${completedCount > 1 ? 's' : ''}`);
}

function openEditModal(id) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;

  els.editTaskId.value = task.id;
  els.editTitle.value = task.title;
  els.editPriority.value = task.priority;
  els.editCategory.value = task.category;
  els.editDue.value = task.dueDate || '';
  els.editNotes.value = task.notes || '';
  els.editError.hidden = true;

  els.editModal.hidden = false;
  els.editTitle.focus();
}

function closeEditModal() {
  els.editModal.hidden = true;
}

function saveEditedTask(e) {
  e.preventDefault();
  const id = els.editTaskId.value;
  const title = els.editTitle.value.trim();

  if (title.length < 2) {
    els.editError.textContent = 'Task title must be at least 2 characters.';
    els.editError.hidden = false;
    return;
  }

  tasks = tasks.map((t) =>
    t.id === id
      ? {
          ...t,
          title,
          priority: els.editPriority.value,
          category: els.editCategory.value,
          dueDate: els.editDue.value,
          notes: els.editNotes.value.trim(),
        }
      : t
  );

  saveTasks();
  renderTasks();
  closeEditModal();
  showToast('Task updated');
}

function showToast(message, canUndo = false) {
  clearTimeout(toastTimer);
  els.toastMessage.textContent = message;
  els.toastUndoBtn.hidden = !canUndo;
  els.toast.hidden = false;
  toastTimer = setTimeout(hideToast, canUndo ? 5000 : 2500);
}

function hideToast() {
  clearTimeout(toastTimer);
  els.toast.hidden = true;
}

function exportTasksJson() {
  const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `taskflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Tasks exported to JSON');
}

function importTasksJson(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!Array.isArray(parsed)) throw new Error('Invalid format');
      const sanitized = parsed
        .filter((item) => item && typeof item.title === 'string' && item.title.trim())
        .map((item) => ({
          id: item.id || generateId(),
          title: item.title.trim(),
          priority: ['high', 'medium', 'low'].includes(item.priority) ? item.priority : 'medium',
          category: item.category || 'Personal',
          dueDate: typeof item.dueDate === 'string' ? item.dueDate : '',
          notes: typeof item.notes === 'string' ? item.notes : '',
          completed: Boolean(item.completed),
          createdAt: Number(item.createdAt) || Date.now(),
        }));
      tasks = sanitized;
      saveTasks();
      renderTasks();
      showToast(`Imported ${sanitized.length} tasks`);
    } catch {
      showToast('Invalid JSON backup file');
    } finally {
      els.importInput.value = '';
    }
  };
  reader.readAsText(file);
}

// Event Listeners
function bindEvents() {
  els.todayDateLabel.textContent = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  els.themeToggle.addEventListener('click', () => {
    const isDark = document.documentElement.classList.contains('dark');
    applyTheme(isDark ? 'light' : 'dark');
  });

  els.taskForm.addEventListener('submit', addTask);

  els.statusTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      els.statusTabs.forEach((t) => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      filters.status = tab.dataset.status;
      renderTasks();
    });
  });

  els.priorityChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      els.priorityChips.forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      filters.priority = chip.dataset.priority;
      renderTasks();
    });
  });

  els.categoryFilter.addEventListener('change', (e) => {
    filters.category = e.target.value;
    renderTasks();
  });

  els.searchInput.addEventListener('input', (e) => {
    filters.search = e.target.value;
    renderTasks();
  });

  els.sortSelect.addEventListener('change', (e) => {
    filters.sort = e.target.value;
    renderTasks();
  });

  els.clearCompletedBtn.addEventListener('click', clearCompleted);
  els.toastUndoBtn.addEventListener('click', undoDelete);

  els.loadSamplesBtn.addEventListener('click', () => {
    tasks = SAMPLE_TASKS.map((t) => ({ ...t, id: generateId() }));
    saveTasks();
    renderTasks();
    showToast('Sample tasks loaded');
  });

  els.resetFiltersBtn.addEventListener('click', () => {
    filters = { status: 'all', priority: 'all', category: 'all', search: '', sort: filters.sort };
    els.searchInput.value = '';
    els.categoryFilter.value = 'all';
    els.statusTabs.forEach((t) => {
      const isAll = t.dataset.status === 'all';
      t.classList.toggle('active', isAll);
      t.setAttribute('aria-selected', String(isAll));
    });
    els.priorityChips.forEach((c) => c.classList.toggle('active', c.dataset.priority === 'all'));
    renderTasks();
  });

  els.editForm.addEventListener('submit', saveEditedTask);
  els.closeEditModalBtn.addEventListener('click', closeEditModal);
  els.cancelEditBtn.addEventListener('click', closeEditModal);
  els.editModal.addEventListener('click', (e) => {
    if (e.target === els.editModal) closeEditModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.editModal.hidden) closeEditModal();
  });

  els.exportBtn.addEventListener('click', exportTasksJson);
  els.importInput.addEventListener('change', importTasksJson);
}

// Initialize
initTheme();
bindEvents();
renderTasks();
