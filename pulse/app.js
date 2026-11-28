(function () {
  'use strict';

  const STORE_KEY = 'pulse.v1';
  const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const state = load();
  let activeTab = 'home';
  let deferredPrompt = null;

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Array.isArray(p.metrics) && Array.isArray(p.entries)) return p;
      }
    } catch (err) {
    }
    return { metrics: [], entries: [], lastMetric: null };
  }

  function save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }

  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function parseNum(v) {
    const n = parseFloat(String(v).trim().replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  function entriesFor(metricId) {
    return state.entries.filter(e => e.metricId === metricId).sort((a, b) => a.ts - b.ts);
  }

  function avg(list) {
    if (!list.length) return 0;
    return list.reduce((s, p) => s + p.value, 0) / list.length;
  }

  function trend(points) {
    if (points.length < 4) return null;
    const last = points.slice(-14);
    const half = Math.floor(last.length / 2);
    const a = avg(last.slice(0, half));
    const b = avg(last.slice(half));
    if (a === 0) return null;
    const pct = ((b - a) / Math.abs(a)) * 100;
    return { pct, dir: pct > 1 ? 1 : pct < -1 ? -1 : 0 };
  }

  function render() {
    $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === activeTab));
    const view = $('#view');
    if (activeTab === 'home') renderHome(view);
    else if (activeTab === 'log') renderLog(view);
    else if (activeTab === 'history') renderHistory(view);
    else renderMore(view);
  }

  function setTab(t) {
    activeTab = t;
    render();
  }

  function renderHome(view) {
    if (!state.metrics.length) {
      view.innerHTML = `
        <div class="empty">
          <div class="empty-icon">📊</div>
          <h2>Willkommen bei Pulse</h2>
          <p>Erfasse Kennzahlen wie Schritte, Ausgaben, Stimmung oder Training – und beobachte deine Trends.</p>
          <button class="btn primary" data-action="goto" data-tab="more">Erste Metrik anlegen</button>
        </div>`;
      return;
    }
    view.innerHTML = state.metrics.map(metric => {
      const pts = entriesFor(metric.id).slice(-30);
      const vals = pts.map(p => p.value);
      const t = trend(pts);
      const stats = vals.length
        ? `<div class="stats">
            <div><span class="stat-label">Ø</span><span class="stat-val">${nf.format(avg(vals))} ${escapeHtml(metric.unit)}</span></div>
            <div><span class="stat-label">Min</span><span class="stat-val">${nf.format(Math.min(...vals))}</span></div>
            <div><span class="stat-label">Max</span><span class="stat-val">${nf.format(Math.max(...vals))}</span></div>
            <div><span class="stat-label">Trend</span><span class="stat-val ${t ? (t.dir > 0 ? 'up' : t.dir < 0 ? 'down' : '') : ''}">${t ? (t.dir > 0 ? '▲ ' : t.dir < 0 ? '▼ ' : '→ ') + nf.format(Math.abs(t.pct)) + ' %' : '–'}</span></div>
          </div>`
        : '';
      return `
        <section class="card" style="--accent:${metric.color}">
          <div class="card-head">
            <span class="dot"></span>
            <h2>${escapeHtml(metric.name)}</h2>
            <span class="unit">${escapeHtml(metric.unit)}</span>
            ${metric.target != null ? `<span class="target">Ziel: ${nf.format(metric.target)}</span>` : ''}
          </div>
          <div class="chart" id="chart-${metric.id}"></div>
          ${stats}
        </section>`;
    }).join('');
    state.metrics.forEach(m => {
      const el = $('#chart-' + m.id);
      if (el) drawChart(el, entriesFor(m.id).slice(-30), m);
    });
  }

  function drawChart(el, points, metric) {
    const W = 300, H = 110, P = 8;
    if (!points.length) {
      el.innerHTML = '<p class="muted small">Noch keine Daten – erfasse einen Wert im Tab „Erfassen“.</p>';
      return;
    }
    const vals = points.map(p => p.value);
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (min === max) { min -= 1; max += 1; }
    const pad = (max - min) * 0.18;
    min -= pad;
    max += pad;
    const n = points.length;
    const x = i => (n === 1 ? W / 2 : P + (i / (n - 1)) * (W - 2 * P));
    const y = v => H - P - ((v - min) / (max - min)) * (H - 2 * P);
    const pts = points.map((p, i) => x(i).toFixed(1) + ',' + y(p.value).toFixed(1));
    const area = P + ',' + (H - P) + ' ' + pts.join(' ') + ' ' + x(n - 1).toFixed(1) + ',' + (H - P);
    const grid = [0.25, 0.5, 0.75].map(f => {
      const gy = (P + f * (H - 2 * P)).toFixed(1);
      return '<line x1="' + P + '" y1="' + gy + '" x2="' + (W - P) + '" y2="' + gy + '" class="grid"/>';
    }).join('');
    const targetLine = metric.target != null && metric.target >= min && metric.target <= max
      ? '<line x1="' + P + '" y1="' + y(metric.target).toFixed(1) + '" x2="' + (W - P) + '" y2="' + y(metric.target).toFixed(1) + '" class="target-line"/>'
      : '';
    const dots = points.map((p, i) =>
      '<circle class="pt" cx="' + x(i).toFixed(1) + '" cy="' + y(p.value).toFixed(1) + '" r="2.6"/>'
    ).join('');
    el.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="Verlauf von ${escapeHtml(metric.name)}">
        <defs>
          <linearGradient id="fill-${metric.id}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="${metric.color}" stop-opacity="0.35"/>
            <stop offset="1" stop-color="${metric.color}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${grid}
        <polygon points="${area}" fill="url(#fill-${metric.id})"/>
        <polyline points="${pts.join(' ')}" fill="none" stroke="${metric.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${targetLine}
        ${dots}
      </svg>
      <div class="chart-meta muted small">${nf.format(vals[0])} → ${nf.format(vals[vals.length - 1])} ${escapeHtml(metric.unit)} · ${n} ${n === 1 ? 'Eintrag' : 'Einträge'}</div>`;
  }

  function renderLog(view) {
    if (!state.metrics.length) {
      view.innerHTML = `
        <div class="empty">
          <div class="empty-icon">✏️</div>
          <h2>Zuerst eine Metrik anlegen</h2>
          <p>Bevor du Werte erfassen kannst, brauchst du mindestens eine Metrik (z. B. „Schritte“).</p>
          <button class="btn primary" data-action="goto" data-tab="more">Metrik anlegen</button>
        </div>`;
      return;
    }
    const options = state.metrics.map(m =>
      '<option value="' + m.id + '"' + (state.lastMetric === m.id ? ' selected' : '') + '>' + escapeHtml(m.name) + '</option>'
    ).join('');
    view.innerHTML = `
      <form id="logForm" class="card form">
        <h2>Wert erfassen</h2>
        <label>Metrik
          <select id="logMetric" required>${options}</select>
        </label>
        <label>Wert
          <input id="logValue" type="number" step="any" required inputmode="decimal" placeholder="z. B. 8,5" autofocus>
        </label>
        <label>Notiz (optional)
          <input id="logNote" type="text" maxlength="120" placeholder="z. B. nach dem Sport">
        </label>
        <button class="btn primary" type="submit">Speichern</button>
      </form>`;
  }

  function renderHistory(view) {
    const sorted = state.entries.slice().sort((a, b) => b.ts - a.ts);
    if (!sorted.length) {
      view.innerHTML = `
        <div class="empty">
          <div class="empty-icon">🗂️</div>
          <h2>Noch keine Einträge</h2>
          <p>Deine erfassten Werte erscheinen hier chronologisch.</p>
          <button class="btn primary" data-action="goto" data-tab="log">Wert erfassen</button>
        </div>`;
      return;
    }
    const groups = new Map();
    sorted.forEach(e => {
      const day = new Date(e.ts).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push(e);
    });
    let html = '';
    groups.forEach((list, day) => {
      html += '<h3 class="day">' + day + '</h3>';
      list.forEach(e => {
        const m = state.metrics.find(mm => mm.id === e.metricId);
        const color = m ? m.color : '#94a3b8';
        const name = m ? m.name : 'Gelöschte Metrik';
        const unit = m ? m.unit : '';
        const time = new Date(e.ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
        html += `
          <div class="entry">
            <span class="dot" style="background:${color}"></span>
            <div class="entry-main">
              <strong>${nf.format(e.value)} ${escapeHtml(unit)}</strong>
              <span class="muted small">${escapeHtml(name)}${e.note ? ' · ' + escapeHtml(e.note) : ''} · ${time}</span>
            </div>
            <button class="icon-btn" data-action="delete-entry" data-id="${e.id}" aria-label="Eintrag löschen">✕</button>
          </div>`;
      });
    });
    view.innerHTML = html;
  }

  function renderMore(view) {
    const metricList = state.metrics.length
      ? state.metrics.map(m => {
          const count = state.entries.filter(e => e.metricId === m.id).length;
          return `
            <div class="entry">
              <span class="dot" style="background:${m.color}"></span>
              <div class="entry-main">
                <strong>${escapeHtml(m.name)}</strong>
                <span class="muted small">${escapeHtml(m.unit)}${m.target != null ? ' · Ziel: ' + nf.format(m.target) : ''} · ${count} ${count === 1 ? 'Eintrag' : 'Einträge'}</span>
              </div>
              <button class="icon-btn" data-action="delete-metric" data-id="${m.id}" aria-label="Metrik löschen">✕</button>
            </div>`;
        }).join('')
      : '<p class="muted">Noch keine Metriken angelegt.</p>';
    view.innerHTML = `
      <form id="metricForm" class="card form">
        <h2>Neue Metrik</h2>
        <label>Name
          <input id="mName" required maxlength="40" placeholder="z. B. Schritte">
        </label>
        <div class="row">
          <label>Einheit
            <input id="mUnit" maxlength="12" placeholder="z. B. Schritte, €, kg">
          </label>
          <label>Farbe
            <input id="mColor" type="color" value="#6366f1">
          </label>
        </div>
        <label>Zielwert (optional)
          <input id="mTarget" type="number" step="any" inputmode="decimal" placeholder="z. B. 10000">
        </label>
        <button class="btn primary" type="submit">Metrik anlegen</button>
      </form>
      <section class="card">
        <h2>Metriken</h2>
        ${metricList}
      </section>
      <section class="card">
        <h2>Daten</h2>
        <div class="btn-row">
          <button class="btn" type="button" data-action="export">Exportieren (JSON)</button>
          <label class="btn">Importieren<input id="importFile" type="file" accept="application/json,.json" hidden></label>
        </div>
        <button class="btn danger" type="button" data-action="reset-all">Alle Daten löschen</button>
      </section>
      <section class="card muted small">
        <p style="margin:0">Pulse speichert alle Daten lokal auf deinem Gerät und funktioniert offline. Version 1.0</p>
      </section>`;
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pulse-export-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Export erstellt');
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.metrics) || !Array.isArray(data.entries)) throw new Error('invalid');
        state.metrics = data.metrics;
        state.entries = data.entries;
        state.lastMetric = data.lastMetric || null;
        save();
        render();
        toast('Importiert ✓');
      } catch (err) {
        toast('Import fehlgeschlagen – ungültige Datei');
      }
    };
    reader.readAsText(file);
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
  }

  document.addEventListener('click', ev => {
    const tabBtn = ev.target.closest('.tab');
    if (tabBtn) { setTab(tabBtn.dataset.tab); return; }
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'goto') {
      setTab(btn.dataset.tab);
    } else if (action === 'delete-entry') {
      state.entries = state.entries.filter(e => e.id !== btn.dataset.id);
      save();
      render();
      toast('Eintrag gelöscht');
    } else if (action === 'delete-metric') {
      if (!window.confirm('Metrik und alle zugehörigen Einträge löschen?')) return;
      state.metrics = state.metrics.filter(m => m.id !== btn.dataset.id);
      state.entries = state.entries.filter(e => e.metricId !== btn.dataset.id);
      if (state.lastMetric === btn.dataset.id) state.lastMetric = null;
      save();
      render();
      toast('Metrik gelöscht');
    } else if (action === 'export') {
      exportData();
    } else if (action === 'reset-all') {
      if (!window.confirm('Wirklich alle Daten löschen? Das kann nicht rückgängig gemacht werden.')) return;
      state.metrics = [];
      state.entries = [];
      state.lastMetric = null;
      save();
      render();
      toast('Alle Daten gelöscht');
    }
  });

  document.addEventListener('submit', ev => {
    ev.preventDefault();
    if (ev.target.id === 'logForm') {
      const metricId = $('#logMetric').value;
      const value = parseNum($('#logValue').value);
      if (value === null) { toast('Bitte einen gültigen Wert eingeben'); return; }
      state.entries.push({
        id: uid(),
        metricId,
        value,
        note: $('#logNote').value.trim(),
        ts: Date.now()
      });
      state.lastMetric = metricId;
      save();
      $('#logValue').value = '';
      $('#logNote').value = '';
      $('#logValue').focus();
      toast('Gespeichert ✓');
    } else if (ev.target.id === 'metricForm') {
      const name = $('#mName').value.trim();
      if (!name) return;
      const target = parseNum($('#mTarget').value);
      state.metrics.push({
        id: uid(),
        name,
        unit: $('#mUnit').value.trim(),
        color: $('#mColor').value || '#6366f1',
        target,
        createdAt: Date.now()
      });
      state.lastMetric = state.metrics[state.metrics.length - 1].id;
      save();
      render();
      toast('Metrik angelegt ✓');
    }
  });

  document.addEventListener('change', ev => {
    if (ev.target.id === 'importFile' && ev.target.files && ev.target.files[0]) {
      importData(ev.target.files[0]);
      ev.target.value = '';
    }
  });

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    $('#installBtn').classList.remove('hidden');
  });

  $('#installBtn').addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    $('#installBtn').classList.add('hidden');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  render();
})();
