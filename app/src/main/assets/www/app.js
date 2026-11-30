/* صفحه اصلی، جزوه، یادداشت، تنظیمات، اعلان‌ها و راه‌اندازی */
'use strict';

/* =================== اعلان‌ها =================== */
function eventAlarm(e) {
  return { id: `event-${e.id}`, at: e.notifyAt, title: `یادآوری: ${e.title}`, body: `${dateTimeText(e.at)}${e.desc ? '\n' + e.desc : ''}`, channel: 'events', screen: 'calendar' };
}
function homeworkAlarm(h) {
  const near = h.end - Math.max(h.notifyAt, Date.now()) < HW_LEAD - MIN;
  return { id: `hw-${h.id}`, at: h.notifyAt, title: near ? `مهلت تکلیف ${h.course} نزدیک است` : `۳ ساعت تا پایان مهلت ${h.course}`, body: `پایان مهلت: ${dateTimeText(h.end)}\n${h.desc}`, channel: 'homework', screen: 'homework' };
}
function studyAlarms(s) {
  return [
    { id: `study-start-${s.id}`, at: s.start, title: 'شروع مطالعه', body: `وقت مطالعه «${s.course}» است؛ ${durText(s.dur * MIN)}. موفق باشی!`, channel: 'study', screen: 'study' },
    { id: `study-end-${s.id}`, at: sessionEnd(s), title: 'پایان مطالعه', body: `مطالعه «${s.course}» تمام شد (${durText(s.dur * MIN)}). خسته نباشی!`, channel: 'study', screen: 'study' },
  ];
}
function upcomingAlarms() {
  const list = [
    ...db.events.filter(e => e.notifyAt).map(eventAlarm),
    ...db.homework.filter(h => !h.done).map(homeworkAlarm),
    ...db.sessions.filter(s => !s.finished && !s.pausedAt).flatMap(studyAlarms),
  ];
  /* اندروید تعداد آلارم‌ها را محدود می‌کند؛ نزدیک‌ترین‌ها ثبت می‌شوند */
  return list.filter(a => a.at > Date.now()).sort((a, b) => a.at - b.at).slice(0, 200);
}
function syncAlarms() { if (N) N.syncAlarms(JSON.stringify(upcomingAlarms())); }
function notifyNow(a) { if (N) N.notifyNow(a.id, a.title, a.body, a.channel, a.screen); }
const notifAllowed = () => !N || N.notificationsAllowed();

/* =================== صفحه اصلی =================== */
const MENU = [
  ['calendar', 'تقویم', 'رویدادها و یادآوری‌ها'],
  ['courses', 'انتخاب واحد', 'دروس، استاد و امتحان'],
  ['schedule', 'برنامه درسی', 'کلاس‌های هفته'],
  ['homework', 'ثبت تکالیف', 'مهلت‌های ارسال'],
  ['study', 'مطالعه', 'تایمر و گزارش'],
  ['files', 'جزوه', 'فایل‌ها و عکس‌ها'],
  ['notes', 'یادداشت', 'نوشته‌های شما'],
];
Screens.home = {
  title: 'دانشیار',
  render() {
    const banner = notifAllowed() ? '' : `<button class="banner" data-act="allow">${icon('bell')}<span>برای دریافت یادآوری‌ها، اعلان برنامه را فعال کنید</span></button>`;
    return `<section class="hero"><img src="logo.png" alt="لوگوی دانشیار"><div><p class="hello">سلام ${esc(db.name)} عزیز خوش اومدی</p><span>${dateText(Date.now(), { weekday: true, year: true })}</span></div></section>${banner}
      <div class="tiles">${MENU.map(([k, t, d]) => `<button class="tile" data-act="go" data-id="${k}"><i>${icon(k)}</i><strong>${t}</strong><span>${d}</span></button>`).join('')}</div>`;
  },
  click(act) { if (act === 'allow') N.requestNotifications(); },
};

/* =================== جزوه =================== */
let fileQuery = '', fileFilter = '';
const sizeText = b => b > 1048576 ? `${fa((b / 1048576).toFixed(1))} مگابایت` : `${fa(Math.max(1, Math.round(b / 1024)))} کیلوبایت`;
const extOf = p => (p.includes('.') ? p.split('.').pop() : 'file').slice(0, 4).toUpperCase();

function fileForm(f, queue = []) {
  openForm({
    title: 'نام‌گذاری جزوه',
    values: f,
    fields: [
      { key: 'name', label: 'نام جزوه', required: true },
      { key: 'course', label: 'درس (اختیاری)', suggest: [...new Set([...courseNames(), ...db.files.map(x => x.course).filter(Boolean)])] },
    ],
    onSave(v) {
      Object.assign(f, { name: v.name, course: v.course });
      save(); render();
      if (queue.length) setTimeout(() => fileForm(queue[0], queue.slice(1)), 0);
    },
  });
}
window.collectFiles = () => {
  if (!N) return;
  const list = JSON.parse(N.takePendingFiles() || '[]');
  if (!list.length) return;
  const added = list.map(x => ({ id: uid(), path: x.path, mime: x.mime, size: x.size, added: x.added, thumb: x.thumb || '', name: x.name.replace(/\.[A-Za-z0-9]{1,8}$/, ''), course: fileFilter }));
  db.files.push(...added);
  save();
  go('files');
  fileForm(added[0], added.slice(1));
};
function fileList() {
  const q = fileQuery.trim();
  const list = db.files.filter(f => (!fileFilter || f.course === fileFilter) && (!q || (f.name + ' ' + f.course).includes(q))).sort((a, b) => b.added - a.added);
  if (!list.length) return empty('files', db.files.length ? 'چیزی پیدا نشد' : 'هنوز جزوه‌ای اضافه نکرده‌اید');
  return list.map(f => `<article class="card file"><button class="open" data-act="open" data-id="${f.id}">${f.thumb ? `<img src="${f.thumb}" alt="">` : `<i>${extOf(f.path)}</i>`}<span><strong>${esc(f.name)}</strong><small>${f.course ? esc(f.course) + ' • ' : ''}${sizeText(f.size)} • ${dateText(f.added)}</small></span></button>${actions(f.id, `<button class="mini" data-act="share" data-id="${f.id}" aria-label="اشتراک‌گذاری">${icon('share')}</button>`)}</article>`).join('');
}
Screens.files = {
  title: 'جزوه',
  render() {
    const courses = [...new Set(db.files.map(f => f.course).filter(Boolean))];
    if (fileFilter && !courses.includes(fileFilter)) fileFilter = '';
    const filters = courses.length ? `<div class="chips scroll">${['', ...courses].map(c => `<button class="chip${c === fileFilter ? ' on' : ''}" data-act="filter" data-id="${esc(c)}">${c ? esc(c) : 'همه'}</button>`).join('')}</div>` : '';
    return `<div class="uploads"><button data-act="pick">${icon('files')}<span>آپلود فایل</span></button><button data-act="photo">${icon('image')}<span>انتخاب عکس</span></button><button data-act="camera">${icon('camera')}<span>دوربین</span></button></div>
      <input class="search" id="search" placeholder="جستجوی جزوه..." value="${esc(fileQuery)}">${filters}<div id="results">${fileList()}</div>`;
  },
  input(value) { fileQuery = value; $('#results').innerHTML = fileList(); },
  click(act, id) {
    const f = byId(db.files, id);
    if (['pick', 'photo', 'camera'].includes(act)) {
      if (!N) return toast('آپلود فقط داخل اپلیکیشن کار می‌کند');
      if (act === 'camera') N.takePhoto(); else N.pickFiles(act === 'photo');
    } else if (act === 'filter') { fileFilter = id; render(); }
    else if (act === 'open' && N) N.openFile(f.path, f.mime, f.name);
    else if (act === 'share' && N) N.shareFile(f.path, f.mime, f.name);
    else if (act === 'edit') fileForm(f);
    else if (act === 'del') confirmDelete('این جزوه', () => { if (N) N.deleteFile(f.path); removeById('files', id); save(); render(); });
  },
};

/* =================== یادداشت =================== */
let noteQuery = '';
function noteForm(n) {
  openForm({
    title: n ? 'ویرایش یادداشت' : 'یادداشت جدید',
    values: n || {},
    fields: [
      { key: 'title', label: 'تیتر', required: true },
      { key: 'body', label: 'توضیحات', type: 'textarea', rows: 9 },
    ],
    onSave(v) {
      upsert(db.notes, { id: n ? n.id : uid(), title: v.title, body: v.body, updated: Date.now() });
      save(); render();
    },
  });
}
function noteList() {
  const q = noteQuery.trim();
  const list = db.notes.filter(n => !q || (n.title + ' ' + n.body).includes(q)).sort((a, b) => b.updated - a.updated);
  if (!list.length) return empty('notes', db.notes.length ? 'چیزی پیدا نشد' : 'اولین یادداشت خود را بنویسید');
  return list.map(n => `<article class="card note" data-act="view" data-id="${n.id}"><div class="head"><h3>${esc(n.title)}</h3>${actions(n.id)}</div>${n.body ? `<p class="text clamp">${esc(n.body)}</p>` : ''}<small>${dateText(n.updated)} • ${timeOf(n.updated)}</small></article>`).join('');
}
Screens.notes = {
  title: 'یادداشت',
  render: () => `<input class="search" id="search" placeholder="جستجوی یادداشت..." value="${esc(noteQuery)}"><div id="results">${noteList()}</div>${fab('یادداشت جدید')}`,
  input(value) { noteQuery = value; $('#results').innerHTML = noteList(); },
  click(act, id) {
    const n = byId(db.notes, id);
    if (act === 'add') noteForm();
    else if (act === 'edit') noteForm(n);
    else if (act === 'del') confirmDelete('این یادداشت', () => { removeById('notes', id); save(); render(); });
    else if (act === 'view') {
      const l = openLayer(`<h2>${esc(n.title)}</h2><p class="text full-note">${esc(n.body)}</p><div class="row sticky"><button class="btn" data-e>ویرایش</button><button class="btn ghost" data-c>بستن</button></div>`);
      l.querySelector('[data-e]').onclick = () => { closeLayer(l); noteForm(n); };
      l.querySelector('[data-c]').onclick = () => closeLayer(l);
    }
  },
};

/* =================== تنظیمات =================== */
Screens.settings = {
  title: 'تنظیمات',
  render() {
    const ok = notifAllowed();
    return `<section class="panel setting"><h3>نام شما</h3><p>${esc(db.name)}</p><button class="btn wide" data-act="rename">تغییر نام</button></section>
      <section class="panel setting"><h3>اعلان‌ها</h3><p>${ok ? 'اعلان‌ها فعال هستند' : 'اعلان‌ها غیرفعال هستند'}</p><button class="btn wide" data-act="${ok ? 'test' : 'allow'}">${ok ? 'ارسال اعلان آزمایشی' : 'فعال‌سازی اعلان'}</button><button class="btn ghost wide" data-act="system">تنظیمات اعلان گوشی</button><small>اگر یادآوری‌ها دیر می‌رسند، در تنظیمات گوشی محدودیت مصرف باتری برنامه daneshyar را بردارید.</small></section>`;
  },
  click(act) {
    if (act === 'rename') openForm({ title: 'تغییر نام', values: { name: db.name }, fields: [{ key: 'name', label: 'نام شما', required: true, max: 40 }], onSave(v) { db.name = v.name; save(); drawMenu(); render(); } });
    else if (!N) toast('اعلان فقط داخل اپلیکیشن کار می‌کند');
    else if (act === 'test') N.notifyNow('test', 'دانشیار', `${db.name} عزیز، اعلان‌ها درست کار می‌کنند`, 'events', 'settings');
    else if (act === 'allow') N.requestNotifications();
    else if (act === 'system') N.openNotificationSettings();
  },
};

/* =================== ناوبری =================== */
let current = 'home';
function render() {
  const s = Screens[current];
  $('#title').textContent = s.title;
  $('#view').innerHTML = s.render();
  $('#homeBtn').style.visibility = current === 'home' ? 'hidden' : 'visible';
}
function go(screen) {
  if (!Screens[screen]) screen = 'home';
  const changed = screen !== current;
  current = screen;
  setDrawer(false);
  render();
  if (changed) {
    window.scrollTo(0, 0);
    const v = $('#view');
    v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter');
  }
}
function setDrawer(open) { document.body.classList.toggle('drawer-open', open); }
function drawMenu() {
  const items = [['home', 'صفحه اصلی'], ...MENU, ['settings', 'تنظیمات']];
  $('#drawer').innerHTML = `<div class="dhead"><img src="logo.png" alt=""><strong>دانشیار</strong><span>${esc(db.name)}</span></div><div class="ditems">${items.map(([k, t]) => `<button data-go="${k}" class="${k === current ? 'on' : ''}">${icon(k)}${t}</button>`).join('')}</div>`;
}
window.appBack = () => {
  if ($('#welcome')) return false;
  if (layers.length) { closeLayer(); return true; }
  if (document.body.classList.contains('drawer-open')) { setDrawer(false); return true; }
  if (current !== 'home') { go('home'); return true; }
  return false;
};
window.onOpenIntent = () => {
  if (!N || !db.name) return;
  const s = N.takeOpenScreen();
  if (!s) return;
  while (layers.length) closeLayer();
  if (s === 'study') studyTab = 'timer';
  finalizeSessions();
  go(s);
};
window.onAppResume = () => {
  if (!db.name) return;
  finalizeSessions();
  if (!layers.length) { render(); window.collectFiles(); }
};

/* =================== خوش‌آمدگویی =================== */
function welcome() {
  const w = el(`<div id="welcome"><img src="logo.png" alt="لوگوی دانشیار"><h2>به دانشیار خوش اومدی</h2><p>همراه برنامه‌ریزی دوران دانشجویی</p><form><label for="uname">اسمت چیه؟</label><input id="uname" maxlength="40" autocomplete="off" placeholder="نام خود را بنویسید"><button class="btn light wide">شروع کنیم</button></form></div>`);
  w.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const name = w.querySelector('input').value.trim();
    if (!name) return toast('لطفاً نام خود را وارد کنید');
    db.name = name;
    save();
    w.querySelector('input').blur();
    w.remove();
    go('home');
    if (N) N.requestNotifications();
  };
  document.body.appendChild(w);
}

function start() {
  $('#menuBtn').innerHTML = icon('menu');
  $('#homeBtn').innerHTML = icon('home');
  $('#menuBtn').onclick = () => { drawMenu(); setDrawer(true); };
  $('#homeBtn').onclick = () => go('home');
  $('#scrim').onclick = () => setDrawer(false);
  $('#drawer').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  $('#view').addEventListener('click', e => {
    const b = e.target.closest('[data-act],[data-day],[data-m]');
    if (!b) return;
    const { act, id } = b.dataset;
    if (act === 'go') go(id); else if (Screens[current].click) Screens[current].click(act, id, b);
  });
  $('#view').addEventListener('input', e => { if (e.target.id === 'search') Screens[current].input(e.target.value); });
  setInterval(() => { if (db.name && Screens[current].tick) Screens[current].tick(); }, 1000);

  loadDb();
  finalizeSessions();
  render();
  if (!db.name) welcome();
  else {
    syncAlarms();
    window.onOpenIntent();
    window.collectFiles();
  }
}
start();
