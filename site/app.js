(function () {
  'use strict';

  // ---------- data loading ----------
  function loadInjectedData() {
    const el = document.getElementById('injected-data');
    if (!el) return null;
    try {
      const raw = el.textContent.trim();
      if (!raw || raw === '{}') return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }

  async function loadReport() {
    const injected = loadInjectedData();
    if (injected && injected.topics) return injected;
    try {
      const res = await fetch('data/report.json');
      if (!res.ok) throw new Error(String(res.status));
      return await res.json();
    } catch (e) {
      throw new Error('Không tải được dữ liệu report.json');
    }
  }

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n));
  const fmtFull = (n) => Number(n ?? 0).toLocaleString('vi-VN');
  const DAY = 86400000;
  function relTime(iso) {
    if (!iso) return '—';
    const diff = Date.now() - new Date(iso).getTime();
    if (diff < 0) return 'vừa xong';
    const d = Math.floor(diff / DAY);
    if (d === 0) { const h = Math.floor(diff / 3600000); return h < 1 ? 'vài phút trước' : h + ' giờ trước'; }
    if (d === 1) return 'hôm qua';
    if (d < 30) return d + ' ngày trước';
    if (d < 365) { const m = Math.floor(d / 30); return m + ' tháng trước'; }
    const y = Math.floor(d / 365); return y + ' năm trước';
  }

  const LANG_COLORS = {
    JavaScript: '#f0db4f', TypeScript: '#3178c6', Python: '#ffd343', 'Jupyter Notebook': '#ffa366',
    'C++': '#f34b7d', 'C#': '#178600', Go: '#00add8', Rust: '#f74c00', Ruby: '#cc342d',
    Java: '#b07219', 'Swift': '#ffac45', 'Kotlin': '#a97bff', 'C': '#555555', 'C++': '#f34b7d',
    'HTML': '#e34c26', 'CSS': '#563d7c', Ruby: '#cc342d', Swift: '#ffac45', PHP: '#777bb4',
    'C/C++': '#f34b7d', 'Dart': '#00b4ab', 'Objective-C': '#438eff', 'Lua': '#5c5dcd',
    'Shell': '#89e051', 'PowerShell': '#012456', 'Dockerfile': '#384d54', 'Makefile': '#427819',
    'MDX': '#ec4899', 'Markdown': '#083fa1', '[Vue]': '#41b883', Vue: '#41b883',
    'Rust': '#f74c00', 'Dart': '#00b4ab', 'Scala': '#dc322f', 'R': '#198ce7',
    'Haskell': '#5e5086', 'Elixir': '#6e4a7e', 'Erlang': '#b83998', 'Nim': '#ffc200',
    'Zig': '#ec915c', 'Julia': '#9558b2', 'OCaml': '#3be133', 'Clojure': '#db5855',
    'F#': '#b845fc', 'Groovy': '#e69daa', 'Groovy ': '#e69daa', 'TeX': '#c7254e',
    'Terraform': '#7b42bc', 'PowerShell': '#012456', 'PowerShell Script': '#012456',
  };
  const langColor = (lang) => LANG_COLORS[lang] || '#8b7bff';

  function avatarStyle(owner) {
    const hue = [...owner].reduce((s, c) => s + c.charCodeAt(0), 0) % 360;
    return `background: linear-gradient(135deg, hsl(${hue}, 72%, 62%), hsl(${(hue + 60) % 360}, 68%, 45%));`;
  }
  function avatarLetter(owner) {
    return (owner || '?').trim().charAt(0).toUpperCase();
  }

  function trendHTML(tr) {
    if (!tr) return '<span class="trend-flat">—</span>';
    if (tr.isBaseline) return '<span class="trend-baseline">mốc ban đầu</span>';
    if (tr.isNew) return '<span class="trend-baseline">mới</span>';
    if (tr.rankChange > 0) return `<span class="trend-up">▲ ${tr.rankChange}</span>`;
    if (tr.rankChange < 0) return `<span class="trend-down">▼ ${Math.abs(tr.rankChange)}</span>`;
    return '<span class="trend-flat">—</span>';
  }
  function deltaHTML(tr) {
    if (!tr || tr.isBaseline) return '';
    const d = tr.delta;
    if (!d) return '';
    return d > 0 ? `<span class="trend-up"> +${fmt(d)} sao</span>` : `<span class="trend-down"> ${fmt(d)} sao</span>`;
  }

  // ---------- state ----------
  let report = null;
  let activeTopic = null;
  let currentRows = [];
  let sortKey = 'rank';
  let sortDir = 'asc'; // for stars/forks/rank
  let liveMode = false;

  // ---------- renderers ----------
  function topicList() {
    if (!report) return [];
    const ids = Object.keys(report.topics);
    return ids.map(id => ({ id, ...report.topics[id] }));
  }

  function renderTopicBar() {
    const bar = $('topicBar');
    bar.innerHTML = '';
    for (const t of topicList()) {
      const btn = document.createElement('button');
      btn.className = 'topic-pill' + (t.id === activeTopic ? ' active' : '');
      btn.type = 'button';
      btn.style.setProperty('--dot', t.color || '#8b7bff');
      btn.innerHTML = `<span class="dot" aria-hidden="true"></span><span>${t.label}</span><span class="pill-count">${t.repos.length}</span>`;
      btn.addEventListener('click', () => { activeTopic = t.id; liveMode = false; render(); });
      bar.appendChild(btn);
    }
  }

  function currentTopic() {
    return report.topics[activeTopic];
  }

  function renderStats() {
    const t = currentTopic();
    const repos = t?.repos || [];
    const totalStars = repos.reduce((s, r) => s + (r.stars || 0), 0);
    const languages = new Set(repos.map(r => r.language).filter(Boolean));
    const top = repos[0];
    const avg = repos.length ? Math.round(totalStars / repos.length) : 0;
    $('statsRow').innerHTML = `
      <div class="stat-card"><div class="stat-top">⭐ Tổng sao</div><div class="stat-value">${fmt(totalStars)}</div><div class="stat-sub">100 repo hàng đầu</div></div>
      <div class="stat-card"><div class="stat-top">👑 Repo số 1</div><div class="stat-value" style="font-size:18px;line-height:1.3">${top ? top.fullName : '—'}</div><div class="stat-sub">${top ? fmtFull(top.stars) : ''} sao</div></div>
      <div class="stat-card"><div class="stat-top">🏷 Ngôn ngữ</div><div class="stat-value">${languages.size}</div><div class="stat-sub">${[...languages].slice(0, 3).join(', ')}</div></div>
      <div class="stat-card"><div class="stat-top">📈 Trung bình</div><div class="stat-value">${fmt(avg)}</div><div class="stat-sub">~${fmt(repos[repos.length - 1]?.stars || 0)} sao ở hạng 100</div></div>
    `;
  }

  function renderPodium() {
    const t = currentTopic();
    const repos = (t?.repos || []).slice(0, 3);
    $('podium').innerHTML = '';
    const medals = ['🥇', '🥈', '🥉'];
    repos.forEach((r, i) => {
      const card = document.createElement('div');
      card.className = 'podium-card';
      card.innerHTML = `
        <div class="podium-head"><span class="podium-rank">${medals[i]}</span></div>
        <div class="podium-name">${r.fullName}</div>
        <div class="podium-stars">⭐ ${fmt(r.stars)}</div>
        <div class="podium-owner">${r.owner} · ${r.language || '?'}</div>
      `;
      card.addEventListener('click', () => openDrawer(r));
      $('podium').appendChild(card);
    });
  }

  function applyFilters() {
    const q = $('searchInput').value.trim().toLowerCase();
    const lang = $('langFilter').value;
    const t = currentTopic();
    let rows = (t?.repos || []).slice();
    if (lang) rows = rows.filter(r => (r.language || '').toLowerCase() === lang.toLowerCase());
    if (q) rows = rows.filter(r => (r.fullName.toLowerCase().includes(q)) || (r.owner.toLowerCase().includes(q)) || (r.description || '').toLowerCase().includes(q));
    // sort
    rows.sort((a, b) => {
      if (sortKey === 'rank') return sortDir === 'asc' ? a.rank - b.rank : b.rank - a.rank;
      if (sortKey === 'stars') return sortDir === 'asc' ? a.stars - b.stars : b.stars - a.stars;
      if (sortKey === 'forks') return sortDir === 'asc' ? a.forks - b.forks : b.forks - a.forks;
      return a.rank - b.rank;
    });
    currentRows = rows;
  }

  function renderTable() {
    const body = $('rankBody');
    body.innerHTML = '';
    const t = currentTopic();
    // result count + lang options
    const languages = new Set();
    for (const r of (t?.repos || [])) if (r.language) languages.add(r.language);
    const sel = $('langFilter');
    const keep = sel.value;
    sel.innerHTML = '<option value="">Tất cả ngôn ngữ</option>';
    [...languages].sort().forEach(l => {
      const o = document.createElement('option'); o.value = l; o.textContent = l;
      sel.appendChild(o);
    });
    if ([...languages].includes(keep)) sel.value = keep;

    const rows = currentRows;
    $('resultCount').textContent = `${rows.length} / ${(t?.repos || []).length} repo`;
    if (!rows.length) {
      $('emptyState').hidden = false;
    } else {
      $('emptyState').hidden = true;
    }
    const fragment = document.createDocumentFragment();
    for (const r of rows) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="col-rank"><span class="rank-badge ${r.rank === 1 ? 'r1' : r.rank === 2 ? 'r2' : r.rank === 3 ? 'r3' : ''}">${r.rank}</span></td>
        <td class="col-repo">
          <div class="repo-cell">
            <span class="avatar" style="${avatarStyle(r.owner)}" aria-hidden="true">${avatarLetter(r.owner)}</span>
            <div class="repo-text">
              <div class="repo-name"><a href="${r.url}" target="_blank" rel="noopener">${r.fullName}</a></div>
              <div class="repo-desc">${escapeHtml(r.description || '') || '—'}</div>
              <div class="repo-owner">@${r.owner}</div>
            </div>
          </div>
        </td>
        <td class="col-lang">${r.language ? `<span class="lang-chip"><span class="lang-dot" style="background:${langColor(r.language)}"></span>${r.language}</span>` : '<span class="lang-chip">—</span>'}</td>
        <td class="col-stars"><span class="stars-cell">⭐ ${fmt(r.stars)}</span></td>
        <td class="col-forks"><span class="forks-cell">🍴 ${fmt(r.forks)}</span></td>
        <td class="col-updated">${relTime(r.updatedAt || r.pushedAt)}</td>
        <td class="col-trend">${trendHTML(r.trending)} ${deltaHTML(r.trending)}</td>
      `;
      tr.addEventListener('click', (e) => {
        if (e.target.tagName === 'A') return;
        openDrawer(r);
      });
      fragment.appendChild(tr);
    }
    body.appendChild(fragment);
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderMeta() {
    if (!report) return;
    const chips = ['chip-accent', report.mode === 'daily' ? 'dot-pulse' : ''];
    $('updatedChip').textContent = report.generatedAt
      ? `Cập nhật: ${new Date(report.generatedAt).toLocaleString('vi-VN')}`
      : '—';
    $('modeChip').textContent = report.mode === 'daily' ? 'Mỗi ngày' : 'Mỗi tuần';
    const base = report.topics?.[activeTopic];
    if (base?.error) {
      $('resultCount').textContent = `⚠ Chủ đề lỗi: ${base.error}`;
    }
  }

  function render() {
    if (!report) return;
    renderTopicBar();
    renderStats();
    renderPodium();
    applyFilters();
    renderTable();
    renderMeta();
  }

  // ---------- drawer ----------
  function openDrawer(r) {
    const c = $('drawerContent');
    const tags = (r.topics || []).slice(0, 12).map(t => `<span class="drawer-tag">#${escapeHtml(t)}</span>`).join('');
    c.innerHTML = `
      <div class="drawer-head">
        <span class="drawer-avatar" style="${avatarStyle(r.owner)}">${avatarLetter(r.owner)}</span>
        <div>
          <h2>${escapeHtml(r.fullName)}</h2>
          <div class="owner">@${escapeHtml(r.owner)}</div>
        </div>
      </div>
      <div class="drawer-stars">⭐ ${fmtFull(r.stars)} <small>sao</small></div>
      <div class="drawer-desc">${escapeHtml(r.description || 'Không có mô tả.')}</div>
      <div class="drawer-grid">
        <div class="drawer-stat"><div class="k">🍴 Fork</div><div class="v">${fmtFull(r.forks)}</div></div>
        <div class="drawer-stat"><div class="k">⚠ Vấn đề</div><div class="v">${fmtFull(r.openIssues)}</div></div>
        <div class="drawer-stat"><div class="k">🏷 Ngôn ngữ</div><div class="v">${escapeHtml(r.language || '—')}</div></div>
        <div class="drawer-stat"><div class="k">🛡 Giấy phép</div><div class="v">${escapeHtml(r.license || '—')}</div></div>
      </div>
      ${tags ? `<div class="drawer-tags">${tags}</div>` : ''}
      <a class="drawer-link" href="${r.url}" target="_blank" rel="noopener">⭐ Mở trên GitHub →</a>
      <div class="drawer-meta">
        <span>Cập nhật: ${relTime(r.updatedAt)}</span>
        <span>Push: ${relTime(r.pushedAt)}</span>
        <span>Tạo: ${r.createdAt ? new Date(r.createdAt).toLocaleDateString('vi-VN') : '—'}</span>
      </div>
    `;
    $('drawer').classList.add('open');
    $('drawerScrim').classList.add('open');
    $('drawer').setAttribute('aria-hidden', 'false');
  }
  function closeDrawer() {
    $('drawer').classList.remove('open');
    $('drawerScrim').classList.remove('open');
    $('drawer').setAttribute('aria-hidden', 'true');
  }

  // ---------- CSV export ----------
  function exportCSV() {
    const t = currentTopic();
    const rows = currentRows.length ? currentRows : (t?.repos || []);
    if (!rows.length) { toast('Không có dữ liệu để xuất'); return; }
    const header = ['rank', 'fullName', 'owner', 'stars', 'forks', 'openIssues', 'language', 'license', 'updatedAt', 'url'];
    const lines = [header.join(',')];
    for (const r of rows) {
      lines.push([
        r.rank, quote(r.fullName), quote(r.owner), r.stars, r.forks, r.openIssues, quote(r.language || ''), quote(r.license || ''), r.updatedAt || '', quote(r.url),
      ].join(','));
    }
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `stars-${t.id}-${report.date}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 600);
    toast(`Đã xuất ${rows.length} repo`);
  }
  function quote(s) { return `"${String(s).replace(/"/g, '""')}"`; }

  // ---------- toast ----------
  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  // ---------- live refresh ----------
  async function liveRefresh() {
    const t = currentTopic();
    if (!t) return;
    const btn = $('refreshBtn');
    btn.disabled = true; btn.textContent = 'Đang tải…';
    try {
      const res = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(t.query)}&sort=stars&order=desc&per_page=100`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const repos = (data.items || []).slice(0, 100).map((item, idx) => ({
        rank: idx + 1,
        name: item.name,
        owner: item.owner?.login || '',
        fullName: item.full_name,
        description: item.description || '',
        stars: item.stargazers_count ?? 0,
        forks: item.forks_count ?? 0,
        openIssues: item.open_issues_count ?? 0,
        license: item.license?.spdx_id || null,
        language: item.language || null,
        topics: item.topics || [],
        url: item.html_url,
        updatedAt: item.updated_at,
        pushedAt: item.pushed_at,
        createdAt: item.created_at,
        trending: null,
      }));
      // mutate the active topic in place so all views re-render consistently
      report.topics[activeTopic] = { ...t, repos, totalCount: data.total_count ?? repos.length, updatedAt: new Date().toISOString(), source: 'live-api' };
      report.generatedAt = new Date().toISOString();
      report.mode = 'live';
      liveMode = true;
      render();
      toast(`✔ Đã tải ${repos.length} repo trực tiếp từ GitHub`);
    } catch (err) {
      toast('⚠ Không kết nối tới GitHub — dùng dữ liệu đã lưu (offline)');
    } finally {
      btn.disabled = false; btn.textContent = '⟳ Làm mới trực tiếp';
    }
  }

  // ---------- wiring ----------
  function initEvents() {
    $('searchInput').addEventListener('input', () => { applyFilters(); renderTable(); });
    $('langFilter').addEventListener('change', () => { applyFilters(); renderTable(); });
    document.querySelectorAll('th.sortable').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (sortKey === key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        else { sortKey = key; sortDir = 'desc'; }
        document.querySelectorAll('th.sortable').forEach(x => x.classList.remove('sorted'));
        th.classList.add('sorted');
        applyFilters(); renderTable();
      });
    });
    $('csvBtn').addEventListener('click', exportCSV);
    $('refreshBtn').addEventListener('click', liveRefresh);
    $('drawerClose').addEventListener('click', closeDrawer);
    $('drawerScrim').addEventListener('click', closeDrawer);
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
  }

  async function main() {
    try {
      report = await loadReport();
    } catch (e) {
      document.querySelector('main').innerHTML = `
        <div class="empty-state" style="padding:80px 20px">
          <div class="empty-emoji">📡</div>
          <p>${e.message}</p>
          <p style="margin-top:10px">Chạy pipeline sau: <code>node scripts/fetch-stars.mjs --mode weekly</code> rồi tải lại trang.</p>
        </div>`;
      return;
    }
    initEvents();
    activeTopic = Object.keys(report.topics)[0];
    render();
  }

  // toast element is created here so it exists before any toast call
  const toastEl = document.createElement('div');
  toastEl.id = 'toast'; toastEl.className = 'toast';
  document.body.appendChild(toastEl);

  main();
})();
