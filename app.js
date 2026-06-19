//State & persistence
const LS_KEY = 'todo_app_state';
let todos = [];       // array to store id, todo, completed, userId
let nextLocalId = -1; // negative ids for items you add so they don't interfere with API ids
// local save
function saveToLS() {
  localStorage.setItem(LS_KEY, JSON.stringify({ todos, nextLocalId })); // I stringified for localStorage
}
// local load
function loadFromLS() {
  const raw = localStorage.getItem(LS_KEY);
  if (!raw) return false; // fetch from API if no local data
  try {
    const parsed = JSON.parse(raw);
    todos = parsed.todos || [];
    nextLocalId = parsed.nextLocalId ?? -1;
    return true;
  } catch { return false; }
}

// HTML References
const pendingList   = document.getElementById('pending-list');
const completedList = document.getElementById('completed-list');
const input         = document.getElementById('new-todo-input');
const submitBtn     = document.getElementById('submit-btn');
const toast         = document.getElementById('toast');

// timer to turn off the toast notification
let toastTimer;
function showToast(msg, isError = false) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

// Render
function createItemEl(todo) {
  const li = document.createElement('li');
  li.className = 'todo-item';
  li.dataset.id = todo.id;

  const titleSpan = document.createElement('span');
  titleSpan.className = 'todo-title';
  titleSpan.textContent = todo.todo;

  const editBtn = document.createElement('button');
  editBtn.className = 'btn btn-edit';
  editBtn.dataset.action = 'edit';
  editBtn.title = 'Edit';

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'btn btn-delete';
  deleteBtn.dataset.action = 'delete';
  deleteBtn.title = 'Delete';

  if (todo.completed) {
    // [move left] [title] [edit] [delete]
    const moveBtn = document.createElement('button');
    moveBtn.className = 'btn btn-move-pending';
    moveBtn.dataset.action = 'toggle';
    moveBtn.title = 'Move to Pending';
    li.append(moveBtn, titleSpan, editBtn, deleteBtn);
  } else {
    // [title] [edit] [delete] [move right]
    const moveBtn = document.createElement('button');
    moveBtn.className = 'btn btn-move-complete';
    moveBtn.dataset.action = 'toggle';
    moveBtn.title = 'Mark Complete';
    li.append(titleSpan, editBtn, deleteBtn, moveBtn);
  }

  return li;
}

function render() {
  pendingList.innerHTML = '';
  completedList.innerHTML = '';
  todos.forEach(t => {
    const el = createItemEl(t);
    (t.completed ? completedList : pendingList).appendChild(el);
  });
}

//API calls
const API = 'https://dummyjson.com/todos';

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// CRUD operations

// GET the initial tasks from API
async function fetchTodos() {
  const data = await apiFetch(`${API}?limit=10&skip=0`);
  todos = data.todos;
  saveToLS();
  render();
}

// POST (add) new task
async function addTodo(text) {
  const tempId = nextLocalId--;
  const newTodo = { id: tempId, todo: text, completed: false, userId: 1 };
  todos.unshift(newTodo);
  saveToLS();
  render();

  try {
    const data = await apiFetch(`${API}/add`, {
      method: 'POST',
      body: JSON.stringify({ todo: text, completed: false, userId: 1 }),
    });
    const idx = todos.findIndex(t => t.id === tempId);
    if (idx !== -1) todos[idx].id = data.id;
    saveToLS();
    showToast('Todo added!');
  } catch {
    showToast('Local storage because dummy API');
  }
}

// DELETE task
async function deleteTodo(id) {
  todos = todos.filter(t => t.id !== id);
  saveToLS();
  render();

  try {
    if (id > 0) await apiFetch(`${API}/${id}`, { method: 'DELETE' });
    showToast('Todo deleted.');
  } catch {
    showToast('Local storage because dummy API');
  }
}

// PUT (toggle) between completed and pending
async function toggleTodo(id) {
  const todo = todos.find(t => t.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  saveToLS();
  render();

  try {
    if (id > 0) {
      await apiFetch(`${API}/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ completed: todo.completed }),
      });
    }
    showToast(todo.completed ? 'Marked complete!' : 'Moved to pending.');
  } catch {
    showToast('Local storage because dummy API.');
  }
}

// PATCH (edit) task
async function updateTodo(id, newText) {
  const todo = todos.find(t => t.id === id);
  if (!todo) return;
  todo.todo = newText;
  saveToLS();
  render();

  try {
    if (id > 0) {
      await apiFetch(`${API}/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ todo: newText }),
      });
    }
    showToast('Todo updated.');
  } catch {
    showToast('Local storage because dummy API.');
  }
}

// Inline editing helpers
function startEdit(li, id) {
  const titleSpan = li.querySelector('.todo-title');
  const currentText = titleSpan.textContent;

  const editInput = document.createElement('input');
  editInput.className = 'edit-input';
  editInput.type = 'text';
  editInput.value = currentText;

  const saveBtn = document.createElement('button');
  saveBtn.className = 'btn btn-save';
  saveBtn.dataset.action = 'save';
  saveBtn.title = 'Save';

  titleSpan.replaceWith(editInput);
  li.querySelector('[data-action="edit"]').replaceWith(saveBtn);

  editInput.focus();
  editInput.select();

  editInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') saveEdit(li, id, editInput.value.trim(), currentText);
  });
}

function saveEdit(li, id, newText, fallback) {
  if (!newText) newText = fallback;
  updateTodo(id, newText);
}

// Event delegation
function handleListClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;

  const li = btn.closest('.todo-item');
  if (!li) return;
  const id = parseInt(li.dataset.id, 10);

  switch (btn.dataset.action) {
    case 'toggle': toggleTodo(id); break;
    case 'delete': deleteTodo(id); break;
    case 'edit':   startEdit(li, id); break;
    case 'save': {
      const editInput = li.querySelector('.edit-input');
      const newText = editInput ? editInput.value.trim() : '';
      const fallback = todos.find(t => t.id === id)?.todo || '';
      saveEdit(li, id, newText, fallback);
      break;
    }
  }
}

pendingList.addEventListener('click', handleListClick);
completedList.addEventListener('click', handleListClick);

// Add todo
function handleAdd() {
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  input.value = '';
  addTodo(text);
}

submitBtn.addEventListener('click', handleAdd);
input.addEventListener('keydown', e => { if (e.key === 'Enter') handleAdd(); });

// Boot
(async () => {
  const hasLocal = loadFromLS();
  if (hasLocal && todos.length > 0) {
    render();
  } else {
    try {
      await fetchTodos();
    } catch {
      showToast('Start adding todos!', true);
      render();
    }
  }
})();
