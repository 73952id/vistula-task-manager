const byId = id => document.getElementById(id);
const form = byId('task-form');
const title = byId('task-title');
const description = byId('task-description');
const submit = byId('task-submit');
const cancel = byId('cancel-edit');
const refresh = byId('refresh-tasks');
const list = byId('task-list');
const status = byId('status-message');
let editingId = null;
let busy = false;
let ready = false;
let config;

async function request(method, query, body) {
  if (!config) {
    const response = await fetch('./config.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load config.json.');
    const settings = await response.json();
    if (!settings.supabaseUrl || !settings.supabasePublishableKey || settings.tableName !== 'tasks') {
      throw new Error('Set the Supabase URL, publishable key, and tableName in config.json.');
    }
    config = settings;
  }
  const url = new URL('/rest/v1/' + config.tableName, config.supabaseUrl);
  url.search = new URLSearchParams(query);
  const headers = { apikey: config.supabasePublishableKey };
  if (method !== 'GET') headers.Prefer = 'return=representation';
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, {
    method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || 'Request failed (HTTP ' + response.status + ').');
  }
  return response.status === 204 ? [] : response.json();
}

function setBusy(value) {
  busy = value;
  submit.disabled = busy || !ready;
  refresh.disabled = busy;
  cancel.disabled = busy;
  list.querySelectorAll('button').forEach(button => { button.disabled = busy; });
}

async function run(action, success = '') {
  if (busy) return;
  setBusy(true);
  status.dataset.error = 'false';
  status.textContent = 'Working…';
  try {
    await action();
    status.textContent = success;
  } catch (error) {
    status.dataset.error = 'true';
    status.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

function resetForm() {
  editingId = null;
  form.reset();
  byId('form-heading').textContent = 'New task';
  submit.textContent = 'Add task';
  cancel.hidden = true;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function taskButton(label, className, action) {
  const button = element('button', className + ' secondary', label);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

async function changeTask(method, id, fields) {
  const [task] = await request(method, { id: 'eq.' + id }, fields);
  if (!task) throw new Error('This task is no longer available. Refresh the list.');
}

function renderTask(task) {
  const item = element('article', 'task-item', '');
  item.dataset.id = String(task.id);
  const actions = element('div', 'actions', '');
  actions.append(
    taskButton('Edit', 'edit-task', () => run(async () => {
      const [current] = await request('GET', { id: 'eq.' + task.id, select: '*' });
      if (!current) throw new Error('This task is no longer available. Refresh the list.');
      editingId = current.id;
      title.value = current.title;
      description.value = current.description ?? '';
      byId('form-heading').textContent = 'Edit task';
      submit.textContent = 'Save changes';
      cancel.hidden = false;
      title.focus();
    })),
    taskButton(task.completed ? 'Reopen' : 'Complete', 'toggle-task', () => run(async () => {
      await changeTask('PATCH', task.id, { completed: !task.completed });
      await loadTasks();
    }, 'Task updated.')),
    taskButton('Delete', 'delete-task', () => {
      if (!window.confirm('Delete “' + task.title + '”?')) return;
      run(async () => {
        await changeTask('DELETE', task.id);
        if (editingId === task.id) resetForm();
        await loadTasks();
      }, 'Task deleted.');
    })
  );
  item.append(
    element('h3', 'task-title', task.title),
    element('p', 'task-description', task.description ?? ''),
    element('p', 'task-status', task.completed ? 'Completed' : 'Incomplete'),
    actions
  );
  return item;
}

async function loadTasks() {
  const tasks = [];
  let lastId = '0';
  while (true) {
    const page = await request('GET', { select: '*', id: 'gt.' + lastId, order: 'id.asc', limit: '500' });
    if (!page.length) break;
    tasks.push(...page);
    lastId = page.at(-1).id;
  }
  list.replaceChildren(...(tasks.length
    ? tasks.reverse().map(renderTask)
    : [element('p', 'empty', 'No tasks yet.')]));
  ready = true;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const taskTitle = title.value.trim();
  if (!taskTitle) {
    status.dataset.error = 'true';
    status.textContent = 'Enter a task title.';
    return;
  }
  const fields = { title: taskTitle, description: description.value.trim() || null };
  run(async () => {
    if (editingId === null) await request('POST', {}, fields);
    else await changeTask('PATCH', editingId, fields);
    resetForm();
    await loadTasks();
  }, 'Task saved.');
});

refresh.addEventListener('click', () => run(loadTasks));
cancel.addEventListener('click', resetForm);
run(loadTasks);
