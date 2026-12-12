/* هسته برنامه: ذخیره‌سازی، ابزارها، فرم‌ها و انتخابگر تاریخ */
'use strict';

const N = window.Native || null;
const MIN = 60000, HOUR = 3600000, DAY = 86400000;
const Screens = {};

/* ---------- داده‌ها ---------- */
const EMPTY = () => ({ name: '', events: [], courses: [], classes: [], homework: [], sessions: [], files: [], notes: [] });
let db = EMPTY();

function loadDb() {
  let raw = '';
  try { raw = N ? N.loadData() : localStorage.getItem('daneshyar') || ''; } catch (e) { /* بدون حافظه */ }
  if (raw) {
    try { db = Object.assign(EMPTY(), JSON.parse(raw)); } catch (e) { db = EMPTY(); }
  }
}
function save() {
  const raw = JSON.stringify(db);
  try { N ? N.saveData(raw) : localStorage.setItem('daneshyar', raw); } catch (e) { toast('ذخیره اطلاعات انجام نشد'); }
  syncAlarms();
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const byId = (list, id) => list.find(x => x.id === id);
function upsert(list, item) {
  const i = list.findIndex(x => x.id === item.id);
  if (i < 0) list.push(item); else list[i] = item;
}
const removeById = (key, id) => { db[key] = db[key].filter(x => x.id !== id); };

/* ---------- متن و عدد ---------- */
const fa = v => String(v).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const en = v => String(v).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');

/* ---------- تاریخ ---------- */
const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
const sameDay = (a, b) => startOfDay(a) === startOfDay(b);
const weekStart = t => addDays(startOfDay(t), -Jalali.weekday(new Date(t)));
const timeOf = t => { const d = new Date(t); return fa(pad(d.getHours()) + ':' + pad(d.getMinutes())); };
function dateText(t, opt = {}) {
  const d = new Date(t), j = Jalali.toJ(d);
  let s = `${fa(j.d)} ${Jalali.MONTHS[j.m - 1]}`;
  if (opt.weekday) s = `${Jalali.DAYS[Jalali.weekday(d)]} ${s}`;
  if (opt.year || j.y !== Jalali.toJ(new Date()).y) s += ` ${fa(j.y)}`;
  return s;
}
const dateTimeText = t => `${dateText(t, { weekday: true })} ساعت ${timeOf(t)}`;
function durText(ms) {
  const m = Math.round(ms / MIN), h = Math.floor(m / 60), r = m % 60;
  if (h && r) return `${fa(h)} ساعت و ${fa(r)} دقیقه`;
  if (h) return `${fa(h)} ساعت`;
  return `${fa(r)} دقیقه`;
}
function leftText(t) {
  const ms = t - Date.now();
  if (ms <= 0) return 'مهلت تمام شده';
  const d = Math.floor(ms / DAY), h = Math.floor(ms % DAY / HOUR), m = Math.max(1, Math.floor(ms % HOUR / MIN));
  if (d) return `${fa(d)} روز${h ? ` و ${fa(h)} ساعت` : ''} مانده`;
  if (h) return `${fa(h)} ساعت و ${fa(m)} دقیقه مانده`;
  return `${fa(m)} دقیقه مانده`;
}

/* ---------- آیکون‌ها ---------- */
const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h10',
  home: 'M4 11l8-7 8 7M6 10v9h4v-5h4v5h4v-9',
  calendar: 'M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1zM4 10h16M8 3v5M16 3v5M9 15l2 2 4-4',
  courses: 'M12 4L2 9l10 5 10-5-10-5zM6 12v5c3 3 9 3 12 0v-5M22 9v6',
  schedule: 'M4 5h16v15H4zM4 10h16M4 15h16M10 5v15',
  homework: 'M9 4h6v3H9zM9 5H6v15h12V5h-3M9 13l2 2 4-4',
  study: 'M12 6c-2-2-5-2-9-1v13c4-1 7-1 9 1 2-2 5-2 9-1V5c-4-1-7-1-9 1zM12 6v13',
  files: 'M3 7a1 1 0 011-1h5l2 2h9a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1z',
  notes: 'M5 4h14v11l-5 5H5zM14 20v-5h5M9 9h6M9 13h3',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
  image: 'M4 5h16v14H4zM4 17l5-6 4 5 3-3 4 4M15.5 9h.01',
  next: 'M9 5l7 7-7 7',
  prev: 'M15 5l-7 7 7 7',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
  pin: 'M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12zM12 11.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-8 15-8 16 0',
  bell: 'M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4',
  check: 'M5 13l4 4L19 7',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  stop: 'M6 6h12v12H6z',
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n]}"/></svg>`;

/* ---------- کمک‌های رابط کاربری ---------- */
const $ = s => document.querySelector(s);
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
const empty = (ic, text) => `<div class="empty">${icon(ic)}<p>${text}</p></div>`;
const fab = label => `<button class="fab" data-act="add">${icon('plus')}<span>${label}</span></button>`;
const actions = (id, extra = '') => `<div class="acts">${extra}<button class="mini" data-act="edit" data-id="${id}" aria-label="ویرایش">${icon('edit')}</button><button class="mini danger" data-act="del" data-id="${id}" aria-label="حذف">${icon('trash')}</button></div>`;
const meta = (ic, text) => text ? `<span class="meta">${icon(ic)}${text}</span>` : '';

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

/* لایه‌های روی صفحه (پنجره‌ها) */
const layers = [];
function openLayer(html, cls = 'sheet') {
  const node = el(`<div class="layer ${cls}"><div class="box">${html}</div></div>`);
  node.addEventListener('click', e => { if (e.target === node) closeLayer(node); });
  $('#layers').appendChild(node);
  layers.push(node);
  if (document.activeElement) document.activeElement.blur();
  return node;
}
function closeLayer(node = layers[layers.length - 1]) {
  if (!node) return;
  layers.splice(layers.indexOf(node), 1);
  node.remove();
}
function ask(message, yes, onYes) {
  const l = openLayer(`<p class="ask">${message}</p><div class="row"><button class="btn danger" data-y>${yes}</button><button class="btn ghost" data-n>انصراف</button></div>`, 'dialog');
  l.querySelector('[data-y]').onclick = () => { closeLayer(l); onYes(); };
  l.querySelector('[data-n]').onclick = () => closeLayer(l);
}
function confirmDelete(what, onYes) { ask(`${what} حذف شود؟`, 'حذف', onYes); }

/* ---------- انتخابگر تاریخ شمسی ---------- */
function monthGrid(jy, jm, selected, dots) {
  const first = Jalali.toDate(jy, jm, 1);
  let h = '<div class="week">' + ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].map(d => `<span>${d}</span>`).join('') + '</div><div class="grid">';
  h += '<i></i>'.repeat(Jalali.weekday(first));
  for (let d = 1; d <= Jalali.monthLength(jy, jm); d++) {
    const t = Jalali.toDate(jy, jm, d).getTime();
    const cls = ['day'];
    if (sameDay(t, Date.now())) cls.push('today');
    if (selected != null && sameDay(t, selected)) cls.push('sel');
    if (Jalali.weekday(new Date(t)) === 6) cls.push('fri');
    const marks = dots ? dots(t).map(k => `<b class="${k}"></b>`).join('') : '';
    h += `<button type="button" class="${cls.join(' ')}" data-day="${t}"><span>${fa(d)}</span><em>${marks}</em></button>`;
  }
  return h + '</div>';
}
function monthHead(jy, jm) {
  return `<div class="mhead"><button type="button" class="mini" data-m="-1" aria-label="ماه قبل">${icon('next')}</button><strong>${Jalali.MONTHS[jm - 1]} ${fa(jy)}</strong><button type="button" class="mini" data-m="1" aria-label="ماه بعد">${icon('prev')}</button></div>`;
}
function shiftMonth(state, step) {
  state.m += step;
  if (state.m < 1) { state.m = 12; state.y--; }
  if (state.m > 12) { state.m = 1; state.y++; }
}
function pickDate(current, onPick) {
  const j = Jalali.toJ(new Date(current || Date.now()));
  const st = { y: j.y, m: j.m };
  const l = openLayer('<div></div>', 'dialog');
  const box = l.querySelector('.box > div');
  const draw = () => {
    box.innerHTML = monthHead(st.y, st.m) + monthGrid(st.y, st.m, current) +
      '<div class="row"><button type="button" class="btn ghost" data-today>امروز</button><button type="button" class="btn ghost" data-close>انصراف</button></div>';
  };
  box.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.m) { shiftMonth(st, +b.dataset.m); draw(); return; }
    if (b.dataset.day) { closeLayer(l); onPick(+b.dataset.day); }
    else if ('today' in b.dataset) { closeLayer(l); onPick(startOfDay(Date.now())); }
    else if ('close' in b.dataset) closeLayer(l);
  };
  draw();
}

/* ---------- فرم‌ساز ---------- */
const options = (n, sel) => Array.from({ length: n }, (_, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${fa(pad(i))}</option>`).join('');
const timeSelect = (key, value) => {
  const [h, m] = (value || '08:00').split(':').map(Number);
  return `<div class="time" data-time="${key}"><select aria-label="ساعت">${options(24, h)}</select><b>:</b><select aria-label="دقیقه">${options(60, m)}</select></div>`;
};
const readTime = node => [...node.querySelectorAll('select')].map(s => pad(s.value)).join(':');
const chips = (list, key) => list.length ? `<div class="chips">${list.map(s => `<button type="button" class="chip" data-fill="${key}" data-value="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : '';

/*
  fields: [{key,label,type,placeholder,required,options,suggest,hint}]
  type: text | textarea | number | date | time | select | toggle | duration | slots
*/
function openForm({ title, fields, values = {}, saveText = 'ذخیره', onSave }) {
  const v = Object.assign({}, values);
  const html = fields.map(f => {
    const val = v[f.key];
    let input = '';
    if (f.type === 'textarea') input = `<textarea data-key="${f.key}" rows="${f.rows || 3}" placeholder="${f.placeholder || ''}">${esc(val)}</textarea>`;
    else if (f.type === 'date') input = `<button type="button" class="datebtn" data-date="${f.key}">${icon('calendar')}<span>${val != null ? dateText(val, { weekday: true, year: true }) : 'انتخاب تاریخ'}</span></button>`;
    else if (f.type === 'time') input = timeSelect(f.key, val);
    else if (f.type === 'select') input = `<select class="full" data-key="${f.key}">${f.options.map(o => `<option value="${o[0]}"${String(o[0]) === String(val) ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>`;
    else if (f.type === 'toggle') return `<label class="toggle"><input type="checkbox" data-key="${f.key}"${val ? ' checked' : ''}><i></i><span>${f.label}</span></label>`;
    else if (f.type === 'duration') {
      const m = val || 45;
      input = `<div class="dur"><input inputmode="numeric" data-dh maxlength="2" value="${fa(Math.floor(m / 60))}"><span>ساعت</span><input inputmode="numeric" data-dm maxlength="3" value="${fa(m % 60)}"><span>دقیقه</span></div><div class="chips">${[25, 45, 60, 90, 120].map(x => `<button type="button" class="chip" data-min="${x}">${durText(x * MIN)}</button>`).join('')}</div>`;
    } else if (f.type === 'slots') input = '<div data-slots></div><button type="button" class="btn ghost wide" data-addslot>+ افزودن روز دیگر</button>';
    else input = `<input data-key="${f.key}" ${f.type === 'number' ? 'inputmode="numeric"' : ''} maxlength="${f.max || 120}" placeholder="${f.placeholder || ''}" value="${esc(f.type === 'number' && val != null ? fa(val) : val)}">`;
    return `<div class="field"><label>${f.label}</label>${input}${f.suggest ? chips(f.suggest, f.key) : ''}${f.hint ? `<small>${f.hint}</small>` : ''}</div>`;
  }).join('');

  const l = openLayer(`<h2>${title}</h2><form novalidate>${html}<div class="row sticky"><button type="submit" class="btn">${saveText}</button><button type="button" class="btn ghost" data-close>انصراف</button></div></form>`);
  const form = l.querySelector('form');

  const slotsBox = form.querySelector('[data-slots]');
  const addSlot = s => {
    const n = el(`<div class="slot"><select class="full" aria-label="روز">${Jalali.DAYS.map((d, i) => `<option value="${i}"${i === s.day ? ' selected' : ''}>${d}</option>`).join('')}</select><div class="slotrow"><span>از</span>${timeSelect('from', s.from)}<span>تا</span>${timeSelect('to', s.to)}<button type="button" class="mini danger" data-rmslot aria-label="حذف روز">${icon('trash')}</button></div></div>`);
    slotsBox.appendChild(n);
  };
  if (slotsBox) {
    const key = fields.find(f => f.type === 'slots').key;
    (v[key] && v[key].length ? v[key] : [{ day: 0, from: '08:00', to: '10:00' }]).forEach(addSlot);
  }

  form.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.type === 'submit') return;
    if ('close' in b.dataset) closeLayer(l);
    else if (b.dataset.date) {
      const key = b.dataset.date;
      pickDate(v[key], t => { v[key] = t; b.querySelector('span').textContent = dateText(t, { weekday: true, year: true }); });
    } else if (b.dataset.fill) form.querySelector(`[data-key="${b.dataset.fill}"]`).value = b.dataset.value;
    else if (b.dataset.min) {
      form.querySelector('[data-dh]').value = fa(Math.floor(b.dataset.min / 60));
      form.querySelector('[data-dm]').value = fa(b.dataset.min % 60);
    } else if ('addslot' in b.dataset) addSlot({ day: 0, from: '08:00', to: '10:00' });
    else if ('rmslot' in b.dataset) {
      if (slotsBox.children.length > 1) b.closest('.slot').remove(); else toast('حداقل یک روز لازم است');
    }
  });

  form.onsubmit = e => {
    e.preventDefault();
    for (const f of fields) {
      const node = form.querySelector(`[data-key="${f.key}"]`);
      if (f.type === 'time') v[f.key] = readTime(form.querySelector(`[data-time="${f.key}"]`));
      else if (f.type === 'toggle') v[f.key] = node.checked;
      else if (f.type === 'duration') v[f.key] = (parseInt(en(form.querySelector('[data-dh]').value), 10) || 0) * 60 + (parseInt(en(form.querySelector('[data-dm]').value), 10) || 0);
      else if (f.type === 'slots') v[f.key] = [...slotsBox.children].map(s => ({ day: +s.querySelector('select').value, from: readTime(s.querySelector('[data-time="from"]')), to: readTime(s.querySelector('[data-time="to"]')) }));
      else if (f.type === 'number') {
        const s = en(node.value).replace('٫', '.').replace('/', '.').trim();
        v[f.key] = s === '' ? null : Number(s);
        if (s !== '' && !(v[f.key] >= 0)) return toast(`«${f.label}» باید عدد باشد`);
      } else if (node) v[f.key] = node.value.trim();
      if (f.required && (v[f.key] == null || v[f.key] === '')) return toast(`«${f.label}» را وارد کنید`);
    }
    if (onSave(v) !== false) closeLayer(l);
  };
  return l;
}
/* ترکیب تاریخ و ساعت */
function at(dayMs, hhmm) {
  const d = new Date(dayMs), [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}
const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
