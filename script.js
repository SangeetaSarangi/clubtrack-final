/* ============ ClubTrack — Vanilla JS app ============ */
(() => {
  const LS = {
    users: 'ct_users',
    sessions: 'ct_sessions',
    records: 'ct_records',
    auth: 'ct_auth',
  };

  const read = (k, fb) => {
    try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; }
  };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const getUsers    = () => read(LS.users, []);
  const getSessions = () => read(LS.sessions, []);
  const getRecords  = () => read(LS.records, []);
  const getAuth     = () => read(LS.auth, null);
  const setAuth     = (u) => u ? write(LS.auth, u) : localStorage.removeItem(LS.auth);

  const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

  /* ---------- Toast ---------- */
  const toastEl = document.getElementById('toast');
  let toastTimer;
  const toast = (msg, kind = '') => {
    toastEl.textContent = msg;
    toastEl.className = 'toast ' + kind;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2500);
  };

  /* ---------- Routing (hash-based) ---------- */
  const PUBLIC_PAGES = new Set(['landing', 'login', 'signup', 'forgot']);
  const ADMIN_PAGES  = new Set(['admin-dashboard', 'create-session', 'mark-attendance', 'records', 'profile']);
  const USER_PAGES   = new Set(['user-dashboard', 'profile', 'records']);

  const history = [];

  const tplFor = (page) => document.getElementById('tpl-' + page);

  const guard = (page) => {
    const auth = getAuth();
    if (PUBLIC_PAGES.has(page)) return page;
    if (!auth) return 'login';
    if (auth.role === 'Admin' && !ADMIN_PAGES.has(page)) return 'admin-dashboard';
    if (auth.role === 'User'  && !USER_PAGES.has(page))  return 'user-dashboard';
    return page;
  };

  const navigate = (page, { replace = false, push = true } = {}) => {
    const target = guard(page);
    if (push && history[history.length - 1] !== target) history.push(target);
    if (replace) history.splice(0, history.length, target);
    location.hash = '#' + target;
    render(target);
  };

  const goBack = () => {
    history.pop(); // current
    const prev = history.pop();
    navigate(prev || 'landing');
  };

  const goHome = () => {
    const auth = getAuth();
    if (!auth) navigate('landing', { replace: true });
    else navigate(auth.role === 'Admin' ? 'admin-dashboard' : 'user-dashboard', { replace: true });
  };

  /* ---------- Render ---------- */
  const app = document.getElementById('app');
  const topNav = document.getElementById('topNav');
  const navUser = document.getElementById('navUser');
  const logoutBtn = document.getElementById('logoutBtn');

  const render = (page) => {
    const tpl = tplFor(page);
    app.innerHTML = '';
    if (!tpl) { app.textContent = 'Page not found'; return; }
    app.appendChild(tpl.content.cloneNode(true));

    // Top nav visibility
    const auth = getAuth();
    if (page === 'landing') {
      topNav.classList.add('hidden');
    } else {
      topNav.classList.remove('hidden');
      navUser.textContent = auth ? `${auth.name} (${auth.role})` : '';
      logoutBtn.classList.toggle('hidden', !auth);
    }

    // Wire generic navigation buttons
    app.querySelectorAll('[data-go]').forEach(b => {
      b.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(b.dataset.go);
      });
    });
    app.querySelectorAll('[data-toggle-pwd]').forEach(b => {
      b.addEventListener('click', () => {
        const inp = b.parentElement.querySelector('input');
        inp.type = inp.type === 'password' ? 'text' : 'password';
        b.textContent = inp.type === 'password' ? '👁' : '🙈';
      });
    });

    // Bind logged-in user fields on any page (data-bind="name|email|usn|department|role")
    const auth2 = getAuth();
    if (auth2) {
      app.querySelectorAll('[data-bind]').forEach(el => {
        const key = el.dataset.bind;
        el.textContent = auth2[key] ?? '';
      });
    }

    // Page-specific wiring
    const fn = pageInit[page];
    if (fn) fn();
  };

  /* ---------- Page handlers ---------- */
  const pageInit = {
    login() {
      app.querySelector('#loginForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const email = fd.get('email').trim().toLowerCase();
        const password = fd.get('password');
        const user = getUsers().find(u => u.email.toLowerCase() === email && u.password === password);
        if (!user) return toast('Invalid email or password', 'error');
        setAuth(user);
        toast(`Welcome, ${user.name}`, 'success');
        navigate(user.role === 'Admin' ? 'admin-dashboard' : 'user-dashboard', { replace: true });
      });
    },

    signup() {
      app.querySelector('#signupForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const data = Object.fromEntries(fd.entries());
        for (const k of ['name','usn','department','email','password','role']) {
          if (!String(data[k] || '').trim()) return toast('Please fill all fields', 'error');
        }
        if (data.password.length < 6) return toast('Password must be 6+ characters', 'error');
        const users = getUsers();
        if (users.some(u => u.email.toLowerCase() === data.email.toLowerCase()))
          return toast('Email already registered', 'error');
        const user = { id: uid(), ...data, email: data.email.trim() };
        users.push(user);
        write(LS.users, users);
        toast('Account created. Please login.', 'success');
        navigate('login', { replace: true });
      });
    },

    forgot() {
      app.querySelector('#forgotForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const email = new FormData(e.target).get('email').trim().toLowerCase();
        const user = getUsers().find(u => u.email.toLowerCase() === email);
        if (!user) return toast('Email not found', 'error');
        alert(`Your password is: ${user.password}`);
      });
    },

    profile() {
      const auth = getAuth();
      if (!auth) return navigate('login', { replace: true });
      const form = app.querySelector('#profileForm');
      ['name','usn','department','email','password','role'].forEach(k => {
        const el = form.elements[k]; if (el) el.value = auth[k] || '';
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const data = Object.fromEntries(fd.entries());
        if (data.password.length < 6) return toast('Password must be 6+ characters', 'error');
        const users = getUsers();
        const i = users.findIndex(u => u.id === auth.id);
        if (i < 0) return toast('User not found', 'error');
        users[i] = { ...users[i], ...data, role: users[i].role };
        write(LS.users, users);
        setAuth(users[i]);
        navUser.textContent = `${users[i].name} (${users[i].role})`;
        toast('Profile updated', 'success');
      });
    },

    'create-session'() {
      const form = app.querySelector('#sessionForm');
      const list = app.querySelector('#sessionsList');
      const renderList = () => {
        const sessions = getSessions();
        if (!sessions.length) { list.innerHTML = '<div class="empty">No sessions yet.</div>'; return; }
        list.innerHTML = sessions.map(s => `
          <div class="record-card glass">
            <div class="head"><h3>${esc(s.name)}</h3><span class="badge present">${esc(s.date)} ${esc(s.time)}</span></div>
            <div class="row"><strong>Venue:</strong> ${esc(s.venue)}</div>
            <div class="row"><strong>Hosted By:</strong> ${esc(s.hostedBy)}</div>
            <div class="row"><strong>Resource Person:</strong> ${esc(s.resourcePerson)}</div>
            <div class="row"><strong>Summary:</strong> ${esc(s.summary)}</div>
            <div class="row"><strong>Number of volunteers:</strong> ${s.volunteerCount ?? 0}</div>
            <div class="row"><strong>Volunteer names:</strong> ${esc(s.volunteerNames || '—')}</div>
          </div>
        `).join('');
      };
      renderList();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form).entries());
        for (const k of ['name','date','time','venue','hostedBy','resourcePerson','summary']) {
          if (!String(data[k] || '').trim()) return toast('Please fill all fields', 'error');
        }
        const sessions = getSessions();
        sessions.push({
          id: uid(),
          ...data,
          volunteerCount: Number(data.volunteerCount) || 0,
          volunteerNames: data.volunteerNames || '',
          createdAt: new Date().toISOString(),
        });
        write(LS.sessions, sessions);
        form.reset();
        renderList();
        toast('Session created', 'success');
      });
    },

    'mark-attendance'() {
      const auth = getAuth();
      const form = app.querySelector('#attendanceForm');
      const select = app.querySelector('#sessionSelect');
      const info = app.querySelector('#sessionInfo');
      const usnInput = app.querySelector('#usnInput');
      const usnList = app.querySelector('#usnList');
      const studentInfo = app.querySelector('#studentInfo');
      const sessions = getSessions();
      const users = getUsers();

      sessions.forEach(s => {
        const o = document.createElement('option');
        o.value = s.id; o.textContent = `${s.name} — ${s.date}`;
        select.appendChild(o);
      });
      users.forEach(u => {
        const o = document.createElement('option');
        o.value = u.usn;
        o.label = `${u.name} — ${u.department}`;
        usnList.appendChild(o);
      });

      const updateInfo = () => {
        const s = sessions.find(x => x.id === select.value);
        if (!s) { info.classList.add('hidden'); return; }
        info.classList.remove('hidden');
        info.querySelector('[data-field=venue]').textContent = s.venue || '';
        info.querySelector('[data-field=hostedBy]').textContent = s.hostedBy;
        info.querySelector('[data-field=resourcePerson]').textContent = s.resourcePerson;
        info.querySelector('[data-field=summary]').textContent = s.summary;
        info.querySelector('[data-field=volunteerCount]').textContent = s.volunteerCount ?? 0;
        info.querySelector('[data-field=volunteerNames]').textContent = s.volunteerNames || '—';
      };
      select.addEventListener('change', updateInfo);

      let currentStudent = null;
      const updateStudent = () => {
        const usn = usnInput.value.trim().toUpperCase();
        currentStudent = users.find(u => u.usn.toUpperCase() === usn) || null;
        if (!currentStudent) { studentInfo.classList.add('hidden'); return; }
        studentInfo.classList.remove('hidden');
        studentInfo.querySelector('[data-field=studentName]').textContent = currentStudent.name;
        studentInfo.querySelector('[data-field=department]').textContent = currentStudent.department;
        studentInfo.querySelector('[data-field=email]').textContent = currentStudent.email || '';
      };
      usnInput.addEventListener('input', updateStudent);
      usnInput.addEventListener('change', updateStudent);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form).entries());
        const s = sessions.find(x => x.id === data.sessionId);
        if (!s) return toast('Select a session', 'error');
        if (!currentStudent) return toast('USN not found. Please register the user first.', 'error');
        const records = getRecords();
        if (records.some(r => r.sessionId === s.id && r.usn.toUpperCase() === currentStudent.usn.toUpperCase())) {
          return toast('Attendance already marked for this student in this session', 'error');
        }
        records.unshift({
          id: uid(),
          studentName: currentStudent.name,
          usn: currentStudent.usn.toUpperCase(),
          department: currentStudent.department,
          sessionId: s.id,
          sessionName: s.name,
          venue: s.venue,
          hostedBy: s.hostedBy,
          resourcePerson: s.resourcePerson,
          summary: s.summary,
          volunteerCount: s.volunteerCount ?? 0,
          volunteerNames: s.volunteerNames || '',
          status: data.status,
          markedBy: auth?.name || 'Admin',
          createdAt: new Date().toISOString(),
        });
        write(LS.records, records);
        form.reset();
        info.classList.add('hidden');
        studentInfo.classList.add('hidden');
        currentStudent = null;
        toast('Attendance saved', 'success');
      });
    },

    records() {
      const list = app.querySelector('#recordsList');
      const records = getRecords();
      if (!records.length) { list.innerHTML = '<div class="empty">No attendance records yet.</div>'; return; }
      list.innerHTML = records.map(r => `
        <div class="record-card glass">
          <div class="head">
            <h3>${esc(r.studentName)} <small style="color:#94a3b8">(${esc(r.usn)})</small></h3>
            <span class="badge ${r.status === 'Present' ? 'present' : 'absent'}">${esc(r.status)}</span>
          </div>
          <div class="row"><strong>Department:</strong> ${esc(r.department)}</div>
          <div class="row"><strong>Session:</strong> ${esc(r.sessionName)}</div>
          <div class="row"><strong>Venue:</strong> ${esc(r.venue || '—')}</div>
          <div class="row"><strong>Hosted By:</strong> ${esc(r.hostedBy)}</div>
          <div class="row"><strong>Resource Person:</strong> ${esc(r.resourcePerson)}</div>
          <div class="row"><strong>Summary:</strong> ${esc(r.summary)}</div>
          <div class="row"><strong>Number of volunteers:</strong> ${r.volunteerCount ?? 0}</div>
          <div class="row"><strong>Volunteer names:</strong> ${esc(r.volunteerNames || '—')}</div>
          <div class="row"><strong>Marked By:</strong> ${esc(r.markedBy)}</div>
          <div class="row"><strong>Date &amp; Time:</strong> ${new Date(r.createdAt).toLocaleString()}</div>
        </div>
      `).join('');
    },
  };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));

  /* ---------- Top nav buttons ---------- */
  topNav.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'back') goBack();
    if (btn.dataset.action === 'home') goHome();
  });
  logoutBtn.addEventListener('click', () => {
    setAuth(null);
    history.length = 0;
    toast('Logged out', 'success');
    navigate('landing', { replace: true });
  });

  /* ---------- Boot ---------- */
  window.addEventListener('hashchange', () => {
    const page = location.hash.replace('#','') || 'landing';
    render(guard(page));
  });

  const initial = location.hash.replace('#','') || 'landing';
  navigate(initial, { replace: true });
})();
