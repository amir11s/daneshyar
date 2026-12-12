/* تقویم، انتخاب واحد، برنامه درسی، تکالیف */
'use strict';

/* نام درس‌هایی که کاربر قبلاً وارد کرده (برای انتخاب سریع) */
function courseNames() {
  return [...new Set([...db.courses.map(c => c.name), ...db.classes.map(c => c.name)])];
}

/* =================== تقویم =================== */
const cal = { y: 0, m: 0, sel: 0 };
const REMIND = [[0, 'در همان زمان'], [10, '۱۰ دقیقه قبل'], [60, '۱ ساعت قبل'], [180, '۳ ساعت قبل'], [1440, '۱ روز قبل'], [-1, 'بدون یادآوری']];

function selectCalDay(t) {
  const j = Jalali.toJ(new Date(t));
  cal.y = j.y; cal.m = j.m; cal.sel = startOfDay(t);
}
function eventForm(ev) {
  openForm({
    title: ev ? 'ویرایش رویداد' : 'رویداد جدید',
    values: ev ? { ...ev, date: startOfDay(ev.at), time: hhmm(ev.at) } : { date: cal.sel, time: '09:00', remind: 0 },
    fields: [
      { key: 'title', label: 'عنوان رویداد', required: true, placeholder: 'مثلاً جلسه پروژه' },
      { key: 'desc', label: 'توضیحات', type: 'textarea' },
      { key: 'date', label: 'تاریخ', type: 'date', required: true },
      { key: 'time', label: 'ساعت', type: 'time' },
      { key: 'remind', label: 'یادآوری', type: 'select', options: REMIND },
    ],
    onSave(v) {
      const item = { id: ev ? ev.id : uid(), title: v.title, desc: v.desc, at: at(v.date, v.time), remind: +v.remind };
      const now = Date.now();
      item.notifyAt = item.remind < 0 ? 0 : item.at - item.remind * MIN;
      const unchanged = ev && ev.at === item.at && ev.remind === item.remind;
      if (unchanged) item.notifyAt = ev.notifyAt;
      upsert(db.events, item);
      /* اگر زمان یادآوری گذشته ولی رویداد هنوز نرسیده، همین حالا خبر بده */
      if (!unchanged && item.remind >= 0 && item.notifyAt <= now) {
        if (item.at > now - MIN) notifyNow(eventAlarm(item));
        else toast('زمان این رویداد گذشته است، یادآوری ارسال نمی‌شود');
      }
      selectCalDay(item.at);
      save(); render();
    },
  });
}
function dayItems(t) {
  return {
    events: db.events.filter(e => sameDay(e.at, t)).sort((a, b) => a.at - b.at),
    homework: db.homework.filter(h => sameDay(h.end, t)),
    exams: db.courses.filter(c => c.examAt && sameDay(c.examAt, t)),
  };
}
Screens.calendar = {
  title: 'تقویم',
  render() {
    if (!cal.sel) selectCalDay(Date.now());
    const dots = t => { const i = dayItems(t); return [i.events.length && 'ev', i.homework.length && 'hw', i.exams.length && 'ex'].filter(Boolean); };
    const it = dayItems(cal.sel);
    let list = it.events.map(e => `<article class="card"><div class="head"><h3>${esc(e.title)}</h3>${actions(e.id)}</div>${e.desc ? `<p class="text">${esc(e.desc)}</p>` : ''}<div class="metas">${meta('clock', timeOf(e.at))}${meta('bell', REMIND.find(r => r[0] === e.remind)[1])}</div></article>`).join('');
    list += it.homework.map(h => `<article class="card tag hw" data-act="go" data-id="homework"><h3>مهلت تکلیف ${esc(h.course)}</h3><div class="metas">${meta('clock', timeOf(h.end))}</div></article>`).join('');
    list += it.exams.map(c => `<article class="card tag ex" data-act="go" data-id="courses"><h3>امتحان ${esc(c.name)}</h3><div class="metas">${meta('clock', timeOf(c.examAt))}</div></article>`).join('');
    return `<section class="panel" id="cal">${monthHead(cal.y, cal.m)}${monthGrid(cal.y, cal.m, cal.sel, dots)}<div class="legend"><span><b class="ev"></b>رویداد</span><span><b class="hw"></b>تکلیف</span><span><b class="ex"></b>امتحان</span></div></section>
      <h2 class="section">${dateText(cal.sel, { weekday: true, year: true })}</h2>${list || empty('calendar', 'برای این روز چیزی ثبت نشده است')}${fab('افزودن رویداد')}`;
  },
  click(act, id, btn) {
    if (btn.dataset.m) { shiftMonth(cal, +btn.dataset.m); render(); }
    else if (btn.dataset.day) { cal.sel = +btn.dataset.day; render(); }
    else if (act === 'add') eventForm();
    else if (act === 'edit') eventForm(byId(db.events, id));
    else if (act === 'del') confirmDelete('این رویداد', () => { removeById('events', id); save(); render(); });
  },
};

/* =================== انتخاب واحد =================== */
function courseForm(c) {
  openForm({
    title: c ? 'ویرایش درس' : 'درس جدید',
    values: c ? { ...c, examDate: c.examAt ? startOfDay(c.examAt) : null, examTime: c.examAt ? hhmm(c.examAt) : '08:00' } : { examTime: '08:00' },
    fields: [
      { key: 'name', label: 'نام درس', required: true },
      { key: 'units', label: 'تعداد واحد', type: 'number', required: true, max: 3, placeholder: 'مثلاً ۳' },
      { key: 'teacher', label: 'نام استاد' },
      { key: 'examDate', label: 'روز امتحان', type: 'date' },
      { key: 'examTime', label: 'ساعت امتحان', type: 'time' },
    ],
    onSave(v) {
      upsert(db.courses, { id: c ? c.id : uid(), name: v.name, units: v.units, teacher: v.teacher, examAt: v.examDate != null ? at(v.examDate, v.examTime) : 0 });
      save(); render();
      if (!c) toast('درس اضافه شد');
    },
  });
}
Screens.courses = {
  title: 'انتخاب واحد',
  render() {
    const total = db.courses.reduce((s, c) => s + (c.units || 0), 0);
    const list = [...db.courses].sort((a, b) => (a.examAt || Infinity) - (b.examAt || Infinity)).map(c => `<article class="card"><div class="head"><h3>${esc(c.name)}</h3>${actions(c.id)}</div><div class="metas"><span class="badge">${fa(c.units)} واحد</span>${meta('user', esc(c.teacher))}</div><div class="exam">${icon('calendar')}${c.examAt ? `امتحان: ${dateTimeText(c.examAt)}` : 'تاریخ امتحان ثبت نشده'}</div></article>`).join('');
    return `<div class="stats"><div><strong>${fa(total)}</strong><span>مجموع واحدها</span></div><div><strong>${fa(db.courses.length)}</strong><span>تعداد درس‌ها</span></div></div>${list || empty('courses', 'هنوز درسی اضافه نکرده‌اید')}${fab('افزودن درس')}`;
  },
  click(act, id) {
    if (act === 'add') courseForm();
    else if (act === 'edit') courseForm(byId(db.courses, id));
    else if (act === 'del') confirmDelete('این درس', () => { removeById('courses', id); save(); render(); });
  },
};

/* =================== برنامه درسی =================== */
function classForm(c) {
  const uniq = k => [...new Set(db.classes.map(x => x[k]).filter(Boolean))];
  openForm({
    title: c ? 'ویرایش کلاس' : 'کلاس جدید',
    values: c || {},
    fields: [
      { key: 'name', label: 'نام درس', required: true, suggest: c ? null : courseNames() },
      { key: 'room', label: 'کلاس', placeholder: 'مثلاً ۲۰۴', suggest: uniq('room') },
      { key: 'faculty', label: 'دانشکده', placeholder: 'مثلاً دانشکده مهندسی', suggest: uniq('faculty') },
      { key: 'slots', label: 'ساعات برگزاری در هفته', type: 'slots' },
    ],
    onSave(v) {
      if (v.slots.some(s => s.to <= s.from)) { toast('ساعت پایان باید بعد از ساعت شروع باشد'); return false; }
      upsert(db.classes, { id: c ? c.id : uid(), name: v.name, room: v.room, faculty: v.faculty, slots: v.slots });
      save(); render();
    },
  });
}
Screens.schedule = {
  title: 'برنامه درسی',
  render() {
    const today = Jalali.weekday(new Date());
    const html = Jalali.DAYS.map((day, i) => {
      const items = db.classes.flatMap(c => c.slots.filter(s => s.day === i).map(s => ({ c, s }))).sort((a, b) => a.s.from.localeCompare(b.s.from));
      if (!items.length) return '';
      return `<h2 class="section${i === today ? ' now' : ''}">${day}${i === today ? '<span class="badge">امروز</span>' : ''}</h2>` + items.map(({ c, s }) => `<article class="card class"><div class="hours"><strong>${fa(s.from)}</strong><span>${fa(s.to)}</span></div><div class="grow"><div class="head"><h3>${esc(c.name)}</h3>${actions(c.id)}</div><div class="metas">${meta('pin', c.room && `کلاس ${esc(c.room)}`)}${meta('courses', esc(c.faculty))}</div></div></article>`).join('');
    }).join('');
    return (html || empty('schedule', 'برنامه هفتگی شما خالی است')) + fab('افزودن کلاس');
  },
  click(act, id) {
    if (act === 'add') classForm();
    else if (act === 'edit') classForm(byId(db.classes, id));
    else if (act === 'del') confirmDelete('این درس با همه ساعت‌هایش', () => { removeById('classes', id); save(); render(); });
  },
};

/* =================== تکالیف =================== */
const HW_LEAD = 3 * HOUR;
let hwTab = 'open';

function homeworkForm(h) {
  const now = Date.now();
  openForm({
    title: h ? 'ویرایش تکلیف' : 'تکلیف جدید',
    values: h ? { ...h, startDate: startOfDay(h.start), startTime: hhmm(h.start), endDate: startOfDay(h.end), endTime: hhmm(h.end) }
      : { startDate: startOfDay(now), startTime: hhmm(now), endDate: addDays(startOfDay(now), 7), endTime: '23:59' },
    fields: [
      { key: 'course', label: 'نام درس', required: true, suggest: courseNames() },
      { key: 'desc', label: 'توضیحات تکلیف', type: 'textarea', required: true },
      { key: 'startDate', label: 'آغاز مهلت ارسال', type: 'date', required: true },
      { key: 'startTime', label: 'ساعت آغاز', type: 'time' },
      { key: 'endDate', label: 'پایان مهلت ارسال', type: 'date', required: true },
      { key: 'endTime', label: 'ساعت پایان', type: 'time', hint: '۳ ساعت قبل از پایان مهلت به شما یادآوری می‌شود' },
    ],
    onSave(v) {
      const start = at(v.startDate, v.startTime), end = at(v.endDate, v.endTime);
      if (end <= start) { toast('پایان مهلت باید بعد از آغاز آن باشد'); return false; }
      const item = { id: h ? h.id : uid(), course: v.course, desc: v.desc, start, end, done: h ? h.done : false, notifyAt: end - HW_LEAD };
      const unchanged = h && h.end === end;
      if (unchanged) item.notifyAt = h.notifyAt;
      upsert(db.homework, item);
      if (!unchanged && !item.done && item.notifyAt <= Date.now() && end > Date.now()) notifyNow(homeworkAlarm(item));
      save(); render();
    },
  });
}
Screens.homework = {
  title: 'ثبت تکالیف',
  render() {
    const now = Date.now();
    const isOpen = h => !h.done && h.end > now;
    const groups = {
      open: db.homework.filter(isOpen).sort((a, b) => a.end - b.end),
      done: db.homework.filter(h => h.done).sort((a, b) => b.end - a.end),
      late: db.homework.filter(h => !h.done && h.end <= now).sort((a, b) => b.end - a.end),
    };
    const tabs = [['open', 'در جریان'], ['done', 'انجام شده'], ['late', 'مهلت گذشته']].map(([k, t]) => `<button class="${hwTab === k ? 'on' : ''}" data-act="tab" data-id="${k}">${t} (${fa(groups[k].length)})</button>`).join('');
    const list = groups[hwTab].map(h => {
      const pct = Math.max(0, Math.min(100, (now - h.start) / (h.end - h.start) * 100));
      const state = h.done ? 'done' : h.end <= now ? 'late' : h.end - now <= HW_LEAD ? 'urgent' : '';
      const label = h.done ? 'انجام شد' : h.start > now ? 'هنوز آغاز نشده' : leftText(h.end);
      return `<article class="card hwcard ${state}"><div class="head"><h3>${esc(h.course)}</h3>${actions(h.id)}</div><p class="text">${esc(h.desc)}</p><div class="range"><span>آغاز: ${dateTimeText(h.start)}</span><span>پایان: ${dateTimeText(h.end)}</span></div><div class="progress"><i style="width:${h.done ? 100 : pct}%"></i></div><div class="foot"><strong>${label}</strong><button class="btn small ${h.done ? 'ghost' : ''}" data-act="toggle" data-id="${h.id}">${h.done ? 'برگرداندن' : icon('check') + 'انجام دادم'}</button></div></article>`;
    }).join('');
    return `<div class="tabs">${tabs}</div>${list || empty('homework', 'تکلیفی در این بخش نیست')}${fab('ثبت تکلیف')}`;
  },
  click(act, id) {
    if (act === 'tab') { hwTab = id; render(); }
    else if (act === 'add') homeworkForm();
    else if (act === 'edit') homeworkForm(byId(db.homework, id));
    else if (act === 'toggle') { const h = byId(db.homework, id); h.done = !h.done; save(); render(); toast(h.done ? 'آفرین! تکلیف انجام شد' : 'به فهرست برگشت'); }
    else if (act === 'del') confirmDelete('این تکلیف', () => { removeById('homework', id); save(); render(); });
  },
};
