/* مطالعه و گزارش‌ها */
'use strict';

let studyTab = 'timer';
let reportDay = 0;
let reportWeek = 0;

/* زمان پایان یک جلسه با احتساب مکث‌ها */
const sessionEnd = s => s.start + s.dur * MIN + (s.pausedTotal || 0);
function studied(s, now = Date.now()) {
  if (s.finished) return s.actual;
  const until = Math.min(s.pausedAt || now, sessionEnd(s));
  return Math.max(0, until - s.start - (s.pausedTotal || 0));
}
const isRunning = s => !s.finished && s.start <= Date.now();
const activeSessions = () => db.sessions.filter(s => !s.finished).sort((a, b) => a.start - b.start);

/* جلسه‌هایی که زمانشان تمام شده بسته می‌شوند */
function finalizeSessions() {
  let changed = false;
  for (const s of db.sessions) {
    if (!s.finished && !s.pausedAt && Date.now() >= sessionEnd(s)) {
      s.actual = s.dur * MIN;
      s.finished = true;
      changed = true;
    }
  }
  if (changed) save();
  return changed;
}

function sessionForm(s) {
  const now = Date.now();
  openForm({
    title: s ? 'ویرایش برنامه مطالعه' : 'مطالعه جدید',
    saveText: s ? 'ذخیره' : 'ثبت و شروع',
    values: s ? { course: s.course, date: startOfDay(s.start), time: hhmm(s.start), dur: s.dur } : { date: startOfDay(now), time: hhmm(now), dur: 45 },
    fields: [
      { key: 'course', label: 'درس', required: true, suggest: courseNames(), placeholder: 'نام درس را بنویسید یا انتخاب کنید' },
      { key: 'date', label: 'روز', type: 'date', required: true },
      { key: 'time', label: 'ساعت شروع', type: 'time' },
      { key: 'dur', label: 'مدت مطالعه', type: 'duration' },
    ],
    onSave(v) {
      if (v.dur < 1 || v.dur > 720) { toast('مدت مطالعه باید بین ۱ دقیقه و ۱۲ ساعت باشد'); return false; }
      const now = Date.now();
      let start = at(v.date, v.time);
      /* اگر ساعت همین دقیقه انتخاب شده باشد، از همین لحظه شروع می‌شود */
      const immediate = start <= now && now - start < 2 * MIN;
      if (immediate) start = now;
      else if (start < now) { toast('ساعت شروع گذشته است'); return false; }
      const end = start + v.dur * MIN;
      const clash = db.sessions.some(x => !x.finished && (!s || x.id !== s.id) && start < (x.pausedAt ? Infinity : sessionEnd(x)) && end > x.start);
      if (clash) { toast('در این بازه مطالعه دیگری دارید'); return false; }
      const item = { id: s ? s.id : uid(), course: v.course, start, dur: v.dur, pausedTotal: 0, pausedAt: 0, finished: false, actual: 0 };
      upsert(db.sessions, item);
      if (immediate) notifyNow(studyAlarms(item)[0]);
      save(); render();
    },
  });
}

const clockText = ms => {
  const t = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
  return fa((h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s));
};
function timerCard(s) {
  const left = s.dur * MIN - studied(s);
  return `<section class="timer ${s.pausedAt ? 'paused' : ''}" data-session="${s.id}">
    <h2>${esc(s.course)}</h2>
    <div class="ring" style="--p:${(studied(s) / (s.dur * MIN) * 100).toFixed(2)}"><div><strong id="count">${clockText(left)}</strong><span>${s.pausedAt ? 'متوقف شده' : 'باقی‌مانده'}</span></div></div>
    <p>${s.pausedAt ? 'هر وقت آماده بودید ادامه دهید' : `پایان ساعت ${timeOf(sessionEnd(s))}`}</p>
    <div class="row"><button class="btn light" data-act="${s.pausedAt ? 'resume' : 'pause'}" data-id="${s.id}">${icon(s.pausedAt ? 'play' : 'pause')}${s.pausedAt ? 'ادامه' : 'مکث'}</button><button class="btn outline" data-act="finish" data-id="${s.id}">${icon('stop')}پایان</button></div>
  </section>`;
}
function totalsByCourse(list) {
  const map = new Map();
  for (const s of list) map.set(s.course, (map.get(s.course) || 0) + studied(s));
  return [...map].sort((a, b) => b[1] - a[1]);
}
function breakdown(list) {
  const rows = totalsByCourse(list);
  const max = rows.length ? rows[0][1] || 1 : 1;
  return rows.map(([name, ms]) => `<div class="bar"><div><span>${esc(name)}</span><b>${durText(ms)}</b></div><div class="progress"><i style="width:${ms / max * 100}%"></i></div></div>`).join('');
}
const between = (a, b) => db.sessions.filter(s => s.start >= a && s.start < b && s.start <= Date.now());
const sum = list => list.reduce((t, s) => t + studied(s), 0);
const stepper = (label, canNext) => `<div class="mhead panel"><button class="mini" data-act="step" data-id="-1" aria-label="قبلی">${icon('next')}</button><strong>${label}</strong><button class="mini" data-act="step" data-id="1" aria-label="بعدی"${canNext ? '' : ' disabled'}>${icon('prev')}</button></div>`;

function timerTab() {
  const active = activeSessions();
  const running = active.filter(isRunning);
  const planned = active.filter(s => !isRunning(s));
  let h = running.map(timerCard).join('');
  if (!running.length) {
    const today = between(startOfDay(Date.now()), addDays(startOfDay(Date.now()), 1));
    h += `<section class="timer idle"><h2>آماده مطالعه‌ای؟</h2><div class="ring" style="--p:0"><div><strong>${durText(sum(today))}</strong><span>مطالعه امروز</span></div></div><div class="row"><button class="btn light" data-act="add">${icon('play')}شروع مطالعه</button></div></section>`;
  }
  if (planned.length) h += '<h2 class="section">برنامه‌های پیش رو</h2>' + planned.map(s => `<article class="card"><div class="head"><h3>${esc(s.course)}</h3>${actions(s.id)}</div><div class="metas">${meta('calendar', dateTimeText(s.start))}${meta('clock', durText(s.dur * MIN))}</div></article>`).join('');
  return h + fab('برنامه مطالعه');
}
function dayTab() {
  if (!reportDay) reportDay = startOfDay(Date.now());
  const list = between(reportDay, addDays(reportDay, 1)).sort((a, b) => a.start - b.start);
  const rows = list.map(s => `<article class="card"><div class="head"><h3>${esc(s.course)}</h3><div class="acts"><button class="mini danger" data-act="del" data-id="${s.id}" aria-label="حذف">${icon('trash')}</button></div></div><div class="metas">${meta('clock', `شروع ${timeOf(s.start)}`)}${meta('study', `${durText(studied(s))} از ${durText(s.dur * MIN)}`)}</div></article>`).join('');
  return stepper(sameDay(reportDay, Date.now()) ? 'امروز' : dateText(reportDay, { weekday: true }), reportDay < startOfDay(Date.now())) +
    `<div class="stats"><div><strong>${durText(sum(list))}</strong><span>کل مطالعه</span></div><div><strong>${fa(list.length)}</strong><span>تعداد جلسه</span></div></div>` +
    (list.length ? `<section class="panel">${breakdown(list)}</section><h2 class="section">جلسه‌ها</h2>${rows}` : empty('study', 'در این روز مطالعه‌ای ثبت نشده'));
}
function weekTab() {
  if (!reportWeek) reportWeek = weekStart(Date.now());
  const days = Array.from({ length: 7 }, (_, i) => addDays(reportWeek, i));
  const per = days.map(d => sum(between(d, addDays(d, 1))));
  const list = between(reportWeek, addDays(reportWeek, 7));
  const max = Math.max(...per, HOUR);
  const total = sum(list);
  const passed = days.filter(d => d <= Date.now()).length || 1;
  const chart = days.map((d, i) => `<div class="col${sameDay(d, Date.now()) ? ' now' : ''}"><small>${per[i] ? fa(Math.floor(per[i] / HOUR) + ':' + pad(Math.round(per[i] / MIN) % 60)) : ''}</small><div><i style="height:${per[i] / max * 100}%"></i></div><span>${['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'][i]}</span></div>`).join('');
  return stepper(`${dateText(reportWeek)} تا ${dateText(days[6])}`, reportWeek < weekStart(Date.now())) +
    `<div class="stats"><div><strong>${durText(total)}</strong><span>کل مطالعه هفته</span></div><div><strong>${durText(total / passed)}</strong><span>میانگین روزانه</span></div></div>` +
    `<section class="panel"><div class="chart">${chart}</div></section>` +
    (list.length ? `<h2 class="section">به تفکیک درس</h2><section class="panel">${breakdown(list)}</section>` : '');
}
Screens.study = {
  title: 'مطالعه',
  render() {
    finalizeSessions();
    const tabs = [['timer', 'تایمر'], ['day', 'گزارش روزانه'], ['week', 'گزارش هفتگی']].map(([k, t]) => `<button class="${studyTab === k ? 'on' : ''}" data-act="tab" data-id="${k}">${t}</button>`).join('');
    return `<div class="tabs">${tabs}</div>` + { timer: timerTab, day: dayTab, week: weekTab }[studyTab]();
  },
  click(act, id) {
    const s = byId(db.sessions, id);
    if (act === 'tab') { studyTab = id; render(); }
    else if (act === 'add') sessionForm();
    else if (act === 'edit') sessionForm(s);
    else if (act === 'step') {
      if (studyTab === 'day') reportDay = addDays(reportDay, +id); else reportWeek = addDays(reportWeek, 7 * +id);
      render();
    } else if (act === 'pause' && s) { if (Date.now() < sessionEnd(s)) s.pausedAt = Date.now(); save(); render(); }
    else if (act === 'resume' && s) { s.pausedTotal += Date.now() - s.pausedAt; s.pausedAt = 0; save(); render(); }
    else if (act === 'finish' && s) ask('مطالعه همین حالا تمام شود؟', 'بله، تمام شد', () => {
      if (s.finished) return;
      s.actual = studied(s); s.finished = true; s.pausedAt = 0;
      notifyNow({ id: `study-end-${s.id}`, title: 'پایان مطالعه', body: `${durText(s.actual)} «${s.course}» خواندی. خسته نباشی!`, channel: 'study', screen: 'study' });
      save(); render();
    });
    else if (act === 'del') confirmDelete('این مطالعه', () => { removeById('sessions', id); save(); render(); });
  },
  /* به‌روزرسانی ثانیه‌ای تایمر */
  tick() {
    if (finalizeSessions()) { render(); return; }
    if (studyTab !== 'timer') return;
    const shown = new Set([...document.querySelectorAll('[data-session]')].map(n => n.dataset.session));
    if (activeSessions().some(s => isRunning(s) && !shown.has(s.id))) { render(); return; }
    document.querySelectorAll('[data-session]').forEach(card => {
      const s = byId(db.sessions, card.dataset.session);
      if (!s) return;
      card.querySelector('#count').textContent = clockText(s.dur * MIN - studied(s));
      card.querySelector('.ring').style.setProperty('--p', (studied(s) / (s.dur * MIN) * 100).toFixed(2));
    });
  },
};
