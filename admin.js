// ================================================================
// admin.js  —  StepBuilderWebGui Admin Panel Logic
// ================================================================

const API = '/api/steps';
let state = { steps: [], selected: null };

// --- Helpers ---------------------------------------------------

function toast(msg, type) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast ' + (type === 'error' ? 'bg-red-500 text-white shadow-lg shadow-red-500/30' : 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30');
  t.style.opacity = '1';
  t.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(window.__toast);
  window.__toast = setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(-50%) translateY(1rem)'; }, 2000);
}

async function api(method, url, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'API error');
  }
  return res.json();
}

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

// --- Data loading ----------------------------------------------

async function loadSteps() {
  try {
    state.steps = await api('GET', API);
    if (!state.selected || !state.steps.find(s => s.id === state.selected)) {
      state.selected = state.steps.length > 0 ? state.steps[0].id : null;
    }
    render();
  } catch (e) {
    toast('Failed to load steps: ' + e.message, 'error');
  }
}

// --- Render ----------------------------------------------------

function render() {
  renderStepList();
  renderEditor();
  document.getElementById('step-counter').textContent = state.steps.length + ' step' + (state.steps.length !== 1 ? 's' : '');
}

function renderStepList() {
  const el = document.getElementById('step-list');
  if (!state.steps.length) {
    el.innerHTML = '<div class="empty-state text-xs">No steps yet.<br>Click "+ New" to begin.</div>';
    return;
  }
  el.innerHTML = state.steps.map((s, i) => {
    const active = s.id === state.selected;
    const badge = s.badge || 'Step';
    const badgeCls = badge === 'Note' ? 'badge-note' : 'badge-step';
    return `<div class="step-list-item flex items-center gap-2 rounded-lg px-2 py-1.5 cursor-pointer ${active ? 'active' : ''}" data-id="${esc(s.id)}" onclick="selectStep('${esc(s.id)}')">
      <span class="drag-handle text-xs" title="Drag to reorder">&#x2630;</span>
      <span class="badge ${badgeCls} shrink-0">${esc(badge)}</span>
      <span class="text-sm truncate flex-1">${esc(s.title)}</span>
      <button class="btn btn-danger btn-sm opacity-0 group-hover:opacity-100" onclick="event.stopPropagation();deleteStep('${esc(s.id)}')" title="Delete step">&#x2715;</button>
    </div>`;
  }).join('');
}

function renderEditor() {
  const el = document.getElementById('editor-panel');
  const s = state.steps.find(s => s.id === state.selected);
  if (!s) {
    el.innerHTML = '<div class="empty-state text-sm">Select a step from the sidebar to edit it, or create a new one.</div>';
    return;
  }

  const itemsHtml = s.items.map((item, idx) => renderItemEditor(s, item, idx)).join('\n');

  el.innerHTML = `
    <div class="space-y-5">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-bold text-white">Edit Step</h2>
        <button class="btn btn-danger btn-sm" onclick="deleteStep('${esc(s.id)}')">Delete Step</button>
      </div>

      <!-- Step fields -->
      <div class="grid grid-cols-3 gap-3">
        <div>
          <label>Step ID</label>
          <input value="${esc(s.id)}" onchange="updateStepField('${esc(s.id)}','id',this.value)" placeholder="step-unique-id" />
        </div>
        <div>
          <label>Badge</label>
          <select onchange="updateStepField('${esc(s.id)}','badge',this.value)">
            ${['Step','Note','Info','Tip','Warning'].map(b =>
              `<option value="${b}" ${s.badge === b ? 'selected' : ''}>${b}</option>`
            ).join('')}
          </select>
        </div>
        <div>
          <label>Title</label>
          <input value="${esc(s.title || '')}" onchange="updateStepField('${esc(s.id)}','title',this.value)" placeholder="Step title" />
        </div>
      </div>

      <!-- Items -->
      <div>
        <div class="flex items-center justify-between mb-2">
          <label class="!mb-0">Items (${s.items.length})</label>
          <div class="flex gap-1 flex-wrap">
            ${['text','comment','command','editor','callout','link','video','image','gallery','group'].map(t =>
              `<button class="btn btn-ghost btn-sm" onclick="addItem('${esc(s.id)}','${t}')">+${t}</button>`
            ).join('')}
          </div>
        </div>
        <div id="items-container" class="space-y-2">${itemsHtml}</div>
      </div>
    </div>
  `;

  // Attach drag-drop handlers
  document.querySelectorAll('.item-card').forEach(el => {
    el.addEventListener('dragstart', handleDragStart);
    el.addEventListener('dragend', handleDragEnd);
    el.addEventListener('dragover', handleDragOver);
    el.addEventListener('drop', handleDrop);
    el.addEventListener('dragleave', handleDragLeave);
  });
}

function renderItemEditor(step, item, idx) {
  const fields = itemFields(item, step, idx);
  return `
    <div class="item-card p-3" draggable="true" data-idx="${idx}" data-step-id="${esc(step.id)}">
      <div class="flex items-center justify-between mb-2">
        <div class="flex items-center gap-2">
          <span class="drag-handle text-xs">&#x2630;</span>
          <span class="type-badge">${item.type}</span>
          <span class="text-xs text-slate-600">#${idx + 1}</span>
        </div>
        <div class="flex items-center gap-1">
          <button class="btn btn-ghost btn-sm" onclick="moveItem('${esc(step.id)}',${idx},-1)" title="Move up">&#x25B2;</button>
          <button class="btn btn-ghost btn-sm" onclick="moveItem('${esc(step.id)}',${idx},1)" title="Move down">&#x25BC;</button>
          <button class="btn btn-danger btn-sm" onclick="deleteItem('${esc(step.id)}',${idx})" title="Delete item">&#x2715;</button>
        </div>
      </div>
      ${fields}
    </div>
  `;
}

// --- Item field generators -------------------------------------

function itemFields(item, step, idx) {
  switch (item.type) {
    case 'text': return textFields(item, step, idx);
    case 'comment': return commentFields(item, step, idx);
    case 'command': return commandFields(item, step, idx);
    case 'editor': return editorFields(item, step, idx);
    case 'callout': return calloutFields(item, step, idx);
    case 'link': return linkFields(item, step, idx);
    case 'video': return videoFields(item, step, idx);
    case 'image': return imageFields(item, step, idx);
    case 'gallery': return galleryFields(item, step, idx);
    case 'group': return groupFields(item, step, idx);
    default: return '<span class="text-xs text-red-400">Unknown type: ' + item.type + '</span>';
  }
}

function textFields(item, step, idx) {
  return `<div><label>Content</label><textarea onchange="updateItemField('${esc(step.id)}',${idx},'content',this.value)">${esc(item.content || '')}</textarea></div>`;
}

function commentFields(item, step, idx) {
  return `<div><label>Content</label><textarea onchange="updateItemField('${esc(step.id)}',${idx},'content',this.value)">${esc(item.content || '')}</textarea></div>`;
}

function commandFields(item, step, idx) {
  return `<div><label>Command</label><textarea class="code" onchange="updateItemField('${esc(step.id)}',${idx},'command',this.value)">${esc(item.command || '')}</textarea></div>`;
}

function editorFields(item, step, idx) {
  return `
    <div class="mb-2">
      <label>Filename</label>
      <input value="${esc(item.filename || '')}" onchange="updateItemField('${esc(step.id)}',${idx},'filename',this.value)" placeholder="/path/to/file" />
    </div>
    <div>
      <label>Content</label>
      <textarea class="code" rows="6" onchange="updateItemField('${esc(step.id)}',${idx},'content',this.value)">${esc(item.content || '')}</textarea>
    </div>
  `;
}

function calloutFields(item, step, idx) {
  return `
    <div class="grid grid-cols-2 gap-2 mb-2">
      <div>
        <label>Type</label>
        <select onchange="updateItemField('${esc(step.id)}',${idx},'calloutType',this.value)">
          ${['info','success','warning','danger','tip'].map(t =>
            `<option value="${t}" ${item.calloutType === t ? 'selected' : ''}>${t}</option>`
          ).join('')}
        </select>
      </div>
      <div>
        <label>Inline</label>
        <div class="flex items-center gap-2 mt-1.5">
          <input type="checkbox" ${item.isInline ? 'checked' : ''} onchange="updateItemField('${esc(step.id)}',${idx},'isInline',this.checked)" />
          <span class="text-xs text-slate-400">Display inline</span>
        </div>
      </div>
    </div>
    <div>
      <label>Content</label>
      <textarea onchange="updateItemField('${esc(step.id)}',${idx},'content',this.value)">${esc(item.content || '')}</textarea>
    </div>
  `;
}

function linkFields(item, step, idx) {
  return `
    <div class="grid grid-cols-2 gap-2">
      <div>
        <label>URL</label>
        <input value="${esc(item.url || '')}" onchange="updateItemField('${esc(step.id)}',${idx},'url',this.value)" placeholder="https://..." />
      </div>
      <div>
        <label>Text</label>
        <input value="${esc(item.text || '')}" onchange="updateItemField('${esc(step.id)}',${idx},'text',this.value)" placeholder="Link text" />
      </div>
    </div>
  `;
}

function videoFields(item, step, idx) {
  return `
    <div class="mb-2">
      <label>Video URL</label>
      <input value="${esc(item.url || '')}" onchange="updateItemField('${esc(step.id)}',${idx},'url',this.value)" placeholder="YouTube URL or .mp4 URL" />
    </div>
    <div class="grid grid-cols-2 gap-2 mb-2">
      <div>
        <label>Title (optional)</label>
        <input value="${esc(item.title || '')}" onchange="updateItemField('${esc(step.id)}',${idx},'title',this.value)" placeholder="Video title" />
      </div>
      <div>
        <label>Caption (optional)</label>
        <input value="${esc(item.caption || '')}" onchange="updateItemField('${esc(step.id)}',${idx},'caption',this.value)" placeholder="Short description" />
      </div>
    </div>
    ${item.url ? `<div class="mt-2"><label>Preview</label><div class="rounded-lg overflow-hidden border border-white/5">${videoPreview(item.url)}</div></div>` : ''}
  `;
}

function imageFields(item, step, idx) {
  return `
    <div class="grid grid-cols-2 gap-2 mb-2">
      <div>
        <label>Image URL</label>
        <input value="${esc(item.src || '')}" onchange="updateItemField('${esc(step.id)}',${idx},'src',this.value)" placeholder="screenshot.png" />
      </div>
      <div>
        <label>Alt text (optional)</label>
        <input value="${esc(item.alt || '')}" onchange="updateItemField('${esc(step.id)}',${idx},'alt',this.value)" placeholder="Description" />
      </div>
    </div>
    <div>
      <label>Caption (optional)</label>
      <input value="${esc(item.caption || '')}" onchange="updateItemField('${esc(step.id)}',${idx},'caption',this.value)" placeholder="Image caption" />
    </div>
    ${item.src ? `<div class="mt-2"><img src="${esc(item.src)}" alt="${esc(item.alt || '')}" class="image-preview" onerror="this.style.display='none'" /></div>` : ''}
  `;
}

function galleryFields(item, step, idx) {
  const images = item.images || [];
  const rows = images.map((img, i) => `
    <div class="gallery-image-row">
      <span class="text-xs text-slate-500 w-4">${i + 1}</span>
      <input value="${esc(img.src || '')}" onchange="updateGalleryImage('${esc(step.id)}',${idx},${i},'src',this.value)" placeholder="Image URL" />
      <input value="${esc(img.alt || '')}" onchange="updateGalleryImage('${esc(step.id)}',${idx},${i},'alt',this.value)" placeholder="Alt" class="w-32" />
      <input value="${esc(img.caption || '')}" onchange="updateGalleryImage('${esc(step.id)}',${idx},${i},'caption',this.value)" placeholder="Caption" class="flex-1" />
      <button class="btn btn-danger btn-sm" onclick="removeGalleryImage('${esc(step.id)}',${idx},${i})">&#x2715;</button>
    </div>
  `).join('');
  return `
    <div>
      <div class="flex items-center justify-between mb-1">
        <label class="!mb-0">Images (${images.length})</label>
        <button class="btn btn-ghost btn-sm" onclick="addGalleryImage('${esc(step.id)}',${idx})">+ Add image</button>
      </div>
      <div class="space-y-1">${rows || '<span class="text-xs text-slate-500">No images yet</span>'}</div>
    </div>
  `;
}

function groupFields(item, step, idx) {
  const inner = (item.items || []).map((child, ci) => renderItemEditor(step, child, idx + '.' + ci)).join('\n');
  return `
    <div class="pl-3 border-l-2 border-sky-500/30">
      <div class="flex items-center justify-between mb-2">
        <span class="text-xs text-sky-400 font-semibold">Group items (${(item.items||[]).length})</span>
        <div class="flex gap-1">
          ${['text','comment','command','editor','callout','link','video','image','gallery'].map(t =>
            `<button class="btn btn-ghost btn-sm" onclick="addGroupItem('${esc(step.id)}',${idx},'${t}')">+${t}</button>`
          ).join('')}
        </div>
      </div>
      <div class="space-y-2">${inner}</div>
    </div>
  `;
}

// --- Helpers for rendering -------------------------------------

function videoPreview(url) {
  const ytMatch = url.match(/(?:youtube\.com\/(?:embed\/|watch\?v=)|youtu\.be\/)([a-zA-Z0-9_-]+)/);
  if (ytMatch) {
    return `<iframe class="w-full aspect-video" src="https://www.youtube.com/embed/${ytMatch[1]}" frameborder="0" allowfullscreen></iframe>`;
  }
  if (url.match(/\.(mp4|webm|ogg)(\?|$)/i)) {
    return `<video controls class="w-full"><source src="${esc(url)}"></video>`;
  }
  return `<a href="${esc(url)}" class="text-sky-400 underline text-xs" target="_blank">${esc(url)}</a>`;
}

// --- Actions ---------------------------------------------------

function selectStep(id) {
  state.selected = id;
  render();
}

function addStep() {
  const count = state.steps.length + 1;
  const step = { id: 'step-' + count, badge: 'Step', title: 'New Step ' + count, items: [] };
  state.steps.push(step);
  state.selected = step.id;
  render();
  scrollToStep(step.id);
  toast('Step added');
}

function scrollToStep(id) {
  setTimeout(() => {
    const el = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 50);
}

async function deleteStep(id) {
  if (!confirm('Delete this step?')) return;
  try {
    await api('DELETE', API + '/' + encodeURIComponent(id));
    state.steps = state.steps.filter(s => s.id !== id);
    if (state.selected === id) {
      state.selected = state.steps.length > 0 ? state.steps[0].id : null;
    }
    render();
    toast('Step deleted');
  } catch (e) {
    // Optimistic delete (API may not be running)
    state.steps = state.steps.filter(s => s.id !== id);
    if (state.selected === id) {
      state.selected = state.steps.length > 0 ? state.steps[0].id : null;
    }
    render();
    toast('Step deleted (local)');
  }
}

function updateStepField(id, field, value) {
  const s = state.steps.find(s => s.id === id);
  if (s) {
    if (field === 'id') {
      const oldId = s.id;
      if (value && !state.steps.find(x => x.id === value && x !== s)) {
        s.id = value;
        if (state.selected === oldId) state.selected = value;
        renderStepList();
      }
    } else {
      s[field] = value;
    }
  }
}

function addItem(stepId, type) {
  const s = state.steps.find(s => s.id === stepId);
  if (!s) return;
  const defaults = {
    text: { content: '' },
    comment: { content: '' },
    command: { command: '' },
    editor: { filename: '', content: '' },
    callout: { calloutType: 'info', content: '', isInline: false },
    link: { url: '', text: '' },
    video: { url: '', title: '', caption: '' },
    image: { src: '', alt: '', caption: '' },
    gallery: { images: [] },
    group: { items: [] }
  };
  s.items.push({ type, ...defaults[type] });
  renderEditor();
  toast('Added ' + type);
}

function deleteItem(stepId, idx) {
  if (!confirm('Delete this item?')) return;
  const s = state.steps.find(s => s.id === stepId);
  if (s) {
    s.items.splice(idx, 1);
    renderEditor();
    toast('Item removed');
  }
}

function moveItem(stepId, idx, dir) {
  const s = state.steps.find(s => s.id === stepId);
  if (!s) return;
  const newIdx = idx + dir;
  if (newIdx < 0 || newIdx >= s.items.length) return;
  [s.items[idx], s.items[newIdx]] = [s.items[newIdx], s.items[idx]];
  renderEditor();
}

function updateItemField(stepId, idx, field, value) {
  const s = state.steps.find(s => s.id === stepId);
  if (s && s.items[idx]) {
    s.items[idx][field] = value;
  }
}

function addGroupItem(stepId, idx, type) {
  const s = state.steps.find(s => s.id === stepId);
  if (!s || !s.items[idx]) return;
  const g = s.items[idx];
  if (!g.items) g.items = [];
  const defaults = {
    text: { content: '' },
    comment: { content: '' },
    command: { command: '' },
    editor: { filename: '', content: '' },
    callout: { calloutType: 'info', content: '', isInline: false },
    link: { url: '', text: '' },
    video: { url: '', title: '', caption: '' },
    image: { src: '', alt: '', caption: '' },
    gallery: { images: [] }
  };
  g.items.push({ type, ...defaults[type] });
  renderEditor();
}

function updateGalleryImage(stepId, idx, imgIdx, field, value) {
  const s = state.steps.find(s => s.id === stepId);
  if (s && s.items[idx] && s.items[idx].images && s.items[idx].images[imgIdx]) {
    s.items[idx].images[imgIdx][field] = value;
  }
}

function addGalleryImage(stepId, idx) {
  const s = state.steps.find(s => s.id === stepId);
  if (s && s.items[idx]) {
    if (!s.items[idx].images) s.items[idx].images = [];
    s.items[idx].images.push({ src: '', alt: '', caption: '' });
    renderEditor();
  }
}

function removeGalleryImage(stepId, idx, imgIdx) {
  const s = state.steps.find(s => s.id === stepId);
  if (s && s.items[idx] && s.items[idx].images) {
    s.items[idx].images.splice(imgIdx, 1);
    renderEditor();
  }
}

// --- Drag & Drop for items -------------------------------------

let dragSrcIdx = null;

function handleDragStart(e) {
  dragSrcIdx = parseInt(this.dataset.idx, 10);
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}

function handleDragEnd() {
  this.classList.remove('dragging');
  document.querySelectorAll('.item-card').forEach(el => el.classList.remove('drag-over'));
}

function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  this.classList.add('drag-over');
}

function handleDragLeave() {
  this.classList.remove('drag-over');
}

function handleDrop(e) {
  e.preventDefault();
  this.classList.remove('drag-over');
  const targetIdx = parseInt(this.dataset.idx, 10);
  if (dragSrcIdx === null || dragSrcIdx === targetIdx) return;
  const stepId = this.dataset.stepId;
  const s = state.steps.find(s => s.id === stepId);
  if (!s) return;
  const item = s.items.splice(dragSrcIdx, 1)[0];
  s.items.splice(targetIdx, 0, item);
  renderEditor();
  dragSrcIdx = null;
}

// --- Save & Export ---------------------------------------------

async function saveAll() {
  try {
    const steps = state.steps;
    // Save each step
    for (const s of steps) {
      const existing = await api('GET', API + '/' + encodeURIComponent(s.id)).catch(() => null);
      if (existing) {
        await api('PUT', API + '/' + encodeURIComponent(s.id), s);
      } else {
        await api('POST', API, s);
      }
    }
    // Delete steps that were removed
    const serverSteps = await api('GET', API);
    const currentIds = new Set(steps.map(s => s.id));
    for (const ss of serverSteps) {
      if (!currentIds.has(ss.id)) {
        await api('DELETE', API + '/' + encodeURIComponent(ss.id)).catch(() => {});
      }
    }
    // Reorder
    await api('PUT', API + '/reorder', { ids: steps.map(s => s.id) });
    toast('All steps saved');
  } catch (e) {
    toast('Saved locally (server: ' + e.message + ')');
  }
}

async function exportData() {
  try {
    const res = await api('POST', '/api/steps/export');
    toast('Exported ' + res.count + ' steps to ' + res.file);
  } catch (e) {
    toast('Export failed: ' + e.message, 'error');
  }
}

async function reloadFromFile() {
  try {
    const res = await api('POST', '/api/steps/reload');
    await loadSteps();
    toast('Reloaded ' + res.count + ' steps from file');
  } catch (e) {
    toast('Reload failed: ' + e.message, 'error');
  }
}

// --- Init ------------------------------------------------------

loadSteps();
