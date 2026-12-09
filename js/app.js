(() => {
  'use strict';

  const SHEET_ID = '1eRew9GtZz_gpvAuEocC12j8iXREsZ4kCTB9Gz69xFm4';
  const D = window.SHEET_DATA || {};
  const GID = {
    '277518691': 'menu', '1270436232': 'keyboards', '1048614127': 'switches',
    '1088248121': 'monitors', '273261908': 'mouse', '42921253': 'os'
  };
  const TAB_GID = Object.fromEntries(Object.entries(GID).map(([g, t]) => [t, g]));
  const TABS = ['menu', 'keyboards', 'switches', 'monitors', 'mouse', 'os'];

  const TIER_COLORS = {
    'SS+': '#ff3864', 'SS/SS+': '#ff5050', 'SS': '#ff7a3d', 'S+': '#ffa62b', 'S': '#ffd23f',
    'A/S': '#c8e64a', 'A+': '#9ee35a', 'A': '#5fd67a', 'B': '#3cc8e8', 'C': '#5b8cff',
    'D': '#9a6bff', 'F': '#7a7a8c'
  };
  const tierColor = t => TIER_COLORS[t] || '#8a8aa0';

  /* ---------- helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fixHref = u => { const m = /^#gid=(\d+)/.exec(u); return m && GID[m[1]] ? '#' + GID[m[1]] : u; };
  const linkAttrs = u => u.startsWith('#') ? '' : ' target="_blank" rel="noreferrer"';
  const linkHtml = ([t, u], cls = '') => { const h = fixHref(u); return `<a class="${cls}" href="${esc(h)}"${linkAttrs(h)}>${esc(t)}</a>`; };
  const rowMap = row => { const m = {}; for (const c of row) m[c.c] = c; return m; };
  const tidy = s => String(s || '').replace(/[ \t]{3,}/g, ' ').trim();
  const unwrap = s => String(s || '').replace(/\s*\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();

  function cleanLinks(cell) {
    if (!cell || !cell.l) return [];
    const seen = new Set(), out = [];
    for (const [t, u] of cell.l) {
      if (seen.has(u)) continue;
      seen.add(u);
      out.push([tidy(String(t).replace(/\s*\n\s*/g, ' ')) || 'ссылка', u]);
    }
    return out;
  }

  function fmt(s, joinLines = false) {
    const str = joinLines ? String(s || '').replace(/\s*\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ') : String(s || '').replace(/[ \t]{3,}/g, ' ');
    return esc(str).replace(/\n/g, '<br>');
  }

  function rich(cell, joinLines = false) {
    if (!cell) return '';
    let parts = [{ s: cell.t || '' }];
    for (const link of cleanLinks(cell)) {
      const lt = link[0];
      let done = false;
      parts = parts.flatMap(p => {
        if (done || p.a) return [p];
        const i = p.s.indexOf(lt);
        if (i < 0) return [p];
        done = true;
        return [{ s: p.s.slice(0, i) }, { a: link }, { s: p.s.slice(i + lt.length) }];
      });
      if (!done) parts.push({ s: ' ' }, { a: link });
    }
    return parts.map(p => p.a ? linkHtml(p.a, 'inl') : fmt(p.s, joinLines)).join('').trim();
  }

  const onlyLinks = cell => {
    const L = cleanLinks(cell);
    if (!L.length) return false;
    let rest = cell.t;
    for (const [t] of L) rest = rest.replace(t, '');
    return rest.replace(/[\s\/|,]+/g, '').length < 12;
  };

  function priceNum(s) {
    if (!s) return Infinity;
    const str = String(s).replace(/\s/g, '');
    const m = /(\d+(?:[.,]\d+)?)/.exec(str);
    if (!m) return Infinity;
    let n = parseFloat(m[1].replace(',', '.'));
    if (n < 1000 && /[кk]/i.test(str)) n *= 1000;
    return n;
  }

  function recScore(s) {
    let n = 0;
    for (const ch of String(s || '')) {
      if (ch === '👑') n += 3; else if (ch === '🌟') n += 1;
      else if (ch === '➖') n -= 1; else if (ch === '❌') n -= 2; else if (ch === '💀') n -= 3;
    }
    return n;
  }
  function recKind(s) {
    s = String(s || '');
    if (s.includes('👑')) return 'top';
    if (s.includes('🌟')) return 'good';
    if (s.includes('➖')) return 'meh';
    if (s.includes('❌') || s.includes('💀')) return 'bad';
    return 'unknown';
  }
  const REC_LABEL = { top: '👑 Шикарно', good: '🌟 Хорошо', meh: '➖ Не рекомендую', bad: '❌ Плохо', unknown: '❓ Нет оценки' };

  /* ---------- парсинг табличных листов ---------- */
  const HEADER_FIRST = ['Тир', 'Модель', 'Название'];
  const ROLE = {
    tier: ['Тир'], name: ['Модель', 'Свитч', 'Название'], rec: ['Рекомендация', 'Оценка'],
    price: ['Цена', 'Стоимость'], buy: ['Купить', 'установить'], note: ['Примечание', 'заметка']
  };

  function parseSheet(rows, { groups = false } = {}) {
    const pre = [];
    const sections = [];
    let cur = null, pendingIntro = [], noteSpan = null;
    rows.forEach((row, ri) => {
      if (!row.length) return;
      const m = rowMap(row);
      const first = m[0];
      if (first && HEADER_FIRST.includes(first.t) && row.length >= 3) {
        const header = row.map(c => ({ c: c.c, name: c.t }));
        const roles = {};
        for (const [r, names] of Object.entries(ROLE)) {
          const h = header.find(h => names.includes(h.name));
          if (h) roles[r] = h.name;
        }
        cur = { header, roles, intro: pendingIntro, entries: [] };
        pendingIntro = [];
        noteSpan = null;
        sections.push(cur);
        return;
      }
      const single = row.length === 1 && row[0].c === 0;
      if (!cur) {
        if (single && row[0].l) pre.push(row);
        else if (single && row[0].t.length > 20) pendingIntro.push(row[0]);
        else if (single && groups) pendingIntro.push(row[0]);
        else pre.push(row);
        return;
      }
      if (single) {
        noteSpan = null;
        const t = tidy(row[0].t);
        if (groups && t.length < 40) cur.entries.push({ type: 'group', text: t });
        else cur.entries.push({ type: 'note', cell: row[0] });
        return;
      }
      const item = { cells: {}, row: ri };
      for (const h of cur.header) if (m[h.c]) item.cells[h.name] = m[h.c];
      const get = r => cur.roles[r] && item.cells[cur.roles[r]];
      item.tier = tidy(get('tier') && get('tier').t);
      item.name = unwrap(get('name') && get('name').t);
      item.rec = tidy(get('rec') && get('rec').t);
      item.price = unwrap(get('price') && get('price').t);
      item.priceN = priceNum(item.price);
      item.recN = recScore(item.rec);
      item.recK = recKind(item.rec);
      item.buy = [...cleanLinks(get('buy')), ...(get('price') ? cleanLinks(get('price')) : [])];
      let noteCell = get('note');
      if (noteCell) {
        noteSpan = noteCell.rs > 1 ? { left: noteCell.rs - 1, cell: noteCell } : null;
      } else if (noteSpan && noteSpan.left > 0) {
        noteCell = noteSpan.cell;
        item.cells[cur.roles.note] = noteCell;
        noteSpan.left--;
      } else {
        noteSpan = null;
      }
      item.note = noteCell;
      item.section = cur;
      if (item.name) cur.entries.push({ type: 'item', item });
    });
    if (pendingIntro.length && cur) cur.outro = pendingIntro;
    return { pre, sections };
  }

  function infoBlock(preRows, { skip = [] } = {}) {
    const texts = [], links = [], seen = new Set();
    for (const row of preRows) for (const cell of row) {
      const t = tidy(cell.t);
      if (skip.some(s => t.startsWith(s))) continue;
      if (/^[👑🌟➖❌]/u.test(t)) continue;
      if (onlyLinks(cell)) {
        for (const l of cleanLinks(cell)) {
          const href = fixHref(l[1]);
          if (href.startsWith('#') || /^(youtube|telegram|discord)$/i.test(l[0])) continue;
          if (!seen.has(l[1])) { seen.add(l[1]); links.push(l); }
        }
      } else if (t.length >= 40) texts.push(cell);
    }
    if (!texts.length && !links.length) return '';
    return `<section class="info-box">
      ${texts.length ? `<div class="info-text">${texts.map(c => `<p>${rich(c, true)}</p>`).join('')}</div>` : ''}
      ${links.length ? `<div class="info-links">${links.map(l => linkHtml(l, 'chip link-chip')).join('')}</div>` : ''}
    </section>`;
  }

  const Legend = () => `<div class="legend">
      <span>👑 Шикарно</span><span>🌟 Хорошо</span><span>➖ Не рекомендую</span><span>❌ Плохо</span><span>❓ Ждёт оценки</span>
    </div>`;

  /* ---------- подсказка при наведении ---------- */
  const tip = document.createElement('div');
  tip.className = 'hover-tip';
  tip.hidden = true;
  document.body.appendChild(tip);

  function placeTip(x, y) {
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.min(x + 16, window.innerWidth - w - pad);
    const top = y + 18 + h > window.innerHeight - pad ? Math.max(pad, y - h - 12) : y + 18;
    tip.style.left = Math.max(pad, left) + 'px';
    tip.style.top = top + 'px';
  }
  function hideTip() { tip.hidden = true; }

  let tipId = null;
  const canHover = () => window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let lastTouch = 0;
  document.addEventListener('touchstart', () => { lastTouch = Date.now(); tipId = null; hideTip(); }, { passive: true });
  document.addEventListener('mouseover', e => {
    if (!canHover() || Date.now() - lastTouch < 700) return;
    const tr = e.target.closest('tr[data-item]');
    if (!tr) { if (!e.target.closest('.hover-tip')) { tipId = null; hideTip(); } return; }
    if (tr.classList.contains('open')) { tipId = null; hideTip(); return; }
    const id = +tr.dataset.item;
    if (id === tipId) return;
    tipId = id;
    const it = items[id];
    if (!it || !it.note) { hideTip(); return; }
    tip.innerHTML = `<div class="hover-tip-title">${esc(it.name)}</div><div>${rich(it.note, true)}</div>`;
    tip.hidden = false;
    placeTip(e.clientX, e.clientY);
  });
  document.addEventListener('mousemove', e => {
    if (!tip.hidden) placeTip(e.clientX, e.clientY);
  });
  document.addEventListener('mouseleave', () => { tipId = null; hideTip(); }, true);
  window.addEventListener('scroll', hideTip, { passive: true });

  /* ---------- рендер ---------- */
  const tierBadge = t => t ? `<span class="tier-badge" style="--tc:${tierColor(t)}">${esc(t)}</span>` : '';
  const recBadge = r => r ? `<span class="rec rec-${recKind(r)}" title="${esc(REC_LABEL[recKind(r)])}">${esc(r)}</span>` : '';
  const buyLinks = (links, cls = 'buy') => links.map(l => linkHtml(l, cls)).join('');

  /* ---------- модалка ---------- */
  const items = [];
  const register = it => { if (it._id == null) { it._id = items.length; items.push(it); } return it._id; };

  function openItem(id) {
    const it = items[id];
    if (!it) return;
    const r = it.section.roles;
    const skip = new Set([r.tier, r.name, r.rec, r.buy].filter(Boolean));
    const rows = it.section.header
      .filter(h => !skip.has(h.name) && it.cells[h.name])
      .map(h => `<div class="kv"><dt>${esc(h.name)}</dt><dd>${rich(it.cells[h.name])}</dd></div>`).join('');
    $('#modal-body').innerHTML = `
      <div class="m-head">${tierBadge(it.tier)}<h3>${esc(it.name)}</h3>${recBadge(it.rec)}</div>
      <dl class="kvs">${rows}</dl>
      ${it.buy.length ? `<div class="m-buy">${buyLinks(it.buy, 'btn')}</div>` : ''}`;
    $('#modal').hidden = false;
    document.body.classList.add('no-scroll');
  }
  function closeModal() { $('#modal').hidden = true; document.body.classList.remove('no-scroll'); }
  function detailHtml(it) {
    const r = it.section.roles;
    const skip = new Set([r.tier, r.name, r.rec, r.buy].filter(Boolean));
    const fields = it.section.header
      .filter(h => !skip.has(h.name) && it.cells[h.name])
      .map(h => `<div class="dkv"><dt>${esc(h.name)}</dt><dd>${rich(it.cells[h.name], true)}</dd></div>`);
    const extra = (window.ITEM_DETAILS || {})[it.name] || {};
    if (extra.chip) fields.push(`<div class="dkv"><dt>Чип</dt><dd>${esc(extra.chip)}</dd></div>`);
    if (extra.reviews && extra.reviews.length) {
      fields.push(`<div class="dkv"><dt>Обзоры</dt><dd>${extra.reviews.map(l => linkHtml(l, 'mini-buy')).join(' ')}</dd></div>`);
    }
    return `<div class="detail-box${extra.img ? ' has-img' : ''}">
      ${extra.img ? `<div class="detail-img"><img src="${esc(extra.img)}" alt="${esc(it.name)}" loading="lazy"></div>` : ''}
      <div class="detail-body">
        <div class="detail-head">${tierBadge(it.tier)}<strong>${esc(it.name)}</strong>${recBadge(it.rec)}</div>
        ${extra.desc ? `<p class="detail-desc">${esc(extra.desc)}</p>` : ''}
        <dl class="detail-kvs">${fields.join('')}</dl>
        ${it.buy.length ? `<div class="detail-buy">${buyLinks(it.buy, 'btn sm')}</div>` : ''}
      </div>
    </div>`;
  }

  function toggleRow(tr) {
    const next = tr.nextElementSibling;
    if (next && next.classList.contains('detail-row')) {
      next.remove();
      tr.classList.remove('open');
      return;
    }
    const it = items[+tr.dataset.item];
    if (!it) return;
    hideTip();
    tr.classList.add('open');
    const det = document.createElement('tr');
    det.className = 'detail-row';
    det.style.setProperty('--tc', tierColor(it.tier));
    det.innerHTML = `<td colspan="${tr.cells.length}">${detailHtml(it)}</td>`;
    tr.after(det);
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) return closeModal();
    const tr = e.target.closest('tr[data-item]');
    if (tr && !e.target.closest('a')) return toggleRow(tr);
    const card = e.target.closest('[data-item]');
    if (card && !e.target.closest('a')) openItem(+card.dataset.item);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
    if (e.key === 'Enter' && e.target.matches && e.target.matches('tr[data-item]')) return toggleRow(e.target);
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-item]')) openItem(+e.target.dataset.item);
  });

  /* ---------- рендер тир-листа ---------- */
  function buildBlocks(section) {
    const blocks = [];
    for (const e of section.entries) {
      if (e.type !== 'item') { blocks.push(e); continue; }
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'tier' && last.tier === e.item.tier) last.items.push(e.item);
      else blocks.push({ type: 'tier', tier: e.item.tier, items: [e.item] });
    }
    return blocks;
  }

  function renderTable(section) {
    const cols = section.header.filter(h => h.name !== section.roles.tier && h.name !== section.roles.note);
    const blocks = buildBlocks(section);
    let count = 0;
    const renderItems = items => {
      const spanLeft = {};
      return items.map((it, idx) => {
        count++;
        const id = register(it);
        return `<tr data-item="${id}" tabindex="0" style="--tc:${tierColor(it.tier)}">
          ${section.roles.tier ? `<td>${tierBadge(it.tier)}</td>` : ''}
          ${cols.map(h => {
            if (spanLeft[h.name] > 0) { spanLeft[h.name]--; return ''; }
            const c = it.cells[h.name];
            const k = h.name === section.roles.name ? 'name' : h.name === section.roles.note ? 'note' : h.name === section.roles.rec ? 'recc' : h.name === section.roles.price ? 'col-price' : '';
            let v = '', rsAttr = '';
            if (c) {
              v = h.name === section.roles.rec ? recBadge(c.t) : (onlyLinks(c) ? buyLinks(cleanLinks(c), 'mini-buy') : rich(c, true));
              if (c.rs > 1) {
                const eff = Math.min(c.rs, items.length - idx);
                if (eff > 1) { spanLeft[h.name] = eff - 1; rsAttr = ` rowspan="${eff}"`; }
              }
            }
            return `<td class="${k}"${rsAttr}>${v}</td>`;
          }).join('')}
          <td class="col-chev"><span class="chev" aria-hidden="true"></span></td>
        </tr>`;
      }).join('');
    };
    const span = cols.length + (section.roles.tier ? 1 : 0) + 1;
    let prevTier = null;
    const body = blocks.map(b => {
      if (b.type === 'note') return `<tr class="note-row"><td colspan="${span}"><div class="note">${rich(b.cell, true)}</div></td></tr>`;
      if (b.type === 'group') return `<tr class="group-row"><td colspan="${span}">${esc(b.text)}</td></tr>`;
      const tierChanged = prevTier !== null && prevTier !== b.tier;
      prevTier = b.tier;
      const gap = tierChanged ? `<tr class="tier-gap" style="--tc:${tierColor(b.tier)}"><td colspan="${span}"></td></tr>` : '';
      return gap + renderItems(b.items);
    }).join('');
    return {
      count,
      html: `<div class="table-wrap"><table class="tbl">
        <thead><tr>${section.roles.tier ? '<th>Тир</th>' : ''}${cols.map(h => `<th>${esc(h.name)}</th>`).join('')}<th class="col-chev"></th></tr></thead>
        <tbody>${body}</tbody></table></div>`
    };
  }

  /* ---------- страницы ---------- */
  const pageHead = (title, sub, emoji) => `<div class="page-head"><div class="page-emoji">${emoji}</div><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div></div>`;
  const empty = () => `<div class="empty">Ничего не найдено 😔 Попробуйте изменить фильтры.</div>`;

  function tierPage(tab, { title, sub, emoji, skipInfo, pendingTitle }) {
    const parsed = parseSheet(D[tab] || []);
    const sections = parsed.sections;
    const main = sections[sections.length - 1];
    const pending = sections.length > 1 ? sections.slice(0, -1) : [];

    let html = '';
    for (const sec of pending) {
      const r = renderTable(sec);
      if (!r.count) continue;
      const intro = sec.intro.filter(c => !/^Тирлист актуален/.test(c.t));
      html += `<section class="pending">
        <h2>⏳ ${pendingTitle || 'Скамья ожидания'}</h2>
        ${intro.map(c => `<p class="muted">${rich(c, true)}</p>`).join('')}
        ${r.html}</section>`;
    }
    const r = renderTable(main);
    if (pending.length && r.count) html += `<h2 class="section-title">🏆 Основной тир-лист</h2>`;
    else if (!pending.length) {
      const intro = main.intro.filter(c => !/^Тирлист актуален/.test(c.t));
      html += intro.map(c => `<p class="muted">${rich(c, true)}</p>`).join('');
    }
    html += r.count ? r.html : '';

    app.innerHTML = `
      ${pageHead(title, sub, emoji)}
      ${infoBlock(parsed.pre, { skip: skipInfo || [] })}
      ${Legend()}
      ${html || empty()}`;
  }

  /* --- Мониторы --- */
  function monitorsPage() {
    const tab = 'monitors';
    const parsed = parseSheet(D[tab] || [], { groups: true });
    const sec = parsed.sections[0];
    if (!sec) { app.innerHTML = empty(); return; }
    if (sec.intro.length) sec.entries.unshift(...sec.intro.map(c => ({ type: 'group', text: tidy(c.t) })));

    let groupsOut = [], curG = null;
    for (const e of sec.entries) {
      if (e.type === 'group') { curG = { title: e.text, items: [] }; groupsOut.push(curG); continue; }
      if (!curG) { curG = { title: '', items: [] }; groupsOut.push(curG); }
      if (e.type === 'note') { curG.items.push({ isNote: true, cell: e.cell }); continue; }
      curG.items.push(e.item);
    }
    const html = groupsOut.map(g => {
      if (!g.items.some(i => !i.isNote)) return '';
      const groupSec = { header: sec.header, roles: sec.roles, entries: g.items.map(it => it.isNote ? { type: 'note', cell: it.cell } : { type: 'item', item: it }) };
      return `<section class="mon-group">
        ${g.title ? `<h2 class="section-title">${esc(g.title)}</h2>` : ''}
        ${renderTable(groupSec).html}
      </section>`;
    }).join('');

    app.innerHTML = `
      ${pageHead('Мониторы', 'Лучшие мониторы для GD — от бюджетных IPS до 720 Гц OLED', '🖥️')}
      ${infoBlock(parsed.pre)}
      ${html || empty()}`;
  }

  function monCard(it) {
    const id = register(it);
    const c = k => tidy(it.cells[k] && it.cells[k].t);
    const mat = c('Матрица');
    const matCls = /QD/i.test(mat) ? 'qd' : /OLED/i.test(mat) ? 'woled' : 'ips';
    return `<div class="mon-card" data-item="${id}" tabindex="0">
      <div class="mon-top"><span class="mat ${matCls}">${esc(mat)}</span><span class="hz">${esc(c('Частота'))}</span></div>
      <div class="mon-name">${esc(it.name)}</div>
      <div class="mon-specs">
        <span>📐 ${esc(c('Разрешение/диагональ'))}</span>
        <span>⚡ MPRT ${esc(c('MPRT'))}</span>
        ${c('Overdrive профиль') ? `<span>🎛 OD: ${esc(c('Overdrive профиль'))}</span>` : ''}
      </div>
      ${it.note ? `<div class="mon-note">${rich(it.note, true)}</div>` : ''}
      <div class="card-bottom"><span class="price big">${esc(it.price)}</span>${buyLinks(it.buy, 'btn sm')}</div>
    </div>`;
  }

  /* --- Мыши --- */
  function mousePage() {
    const rows = D.mouse || [];
    const hi = rows.findIndex(r => r.some(c => c.t === 'Best Performance'));
    const header = hi >= 0 ? rows[hi] : [];
    const cats = header.map(h => ({ c: h.c, name: h.t, mice: [] }));
    for (const row of rows.slice(hi + 1)) for (const cell of row) {
      const cat = cats.find(k => k.c === cell.c);
      if (cat) cat.mice.push(cell);
    }
    const icons = { 'Best Performance': '🏆', 'Ergo': '🖐️', 'Price/Quality': '💸', 'Fingertipe': '☝️', 'Magnetic': '🧲' };
    const desc = { 'Best Performance': 'Лучшие по производительности', 'Ergo': 'Эргономичные', 'Price/Quality': 'Цена/качество', 'Fingertipe': 'Для фингертип-хвата', 'Magnetic': 'С магнитными кнопками' };
    const cells = rows.slice(0, Math.max(hi, 0)).flat();
    app.innerHTML = `
      ${pageHead('Мыши', 'Подборка мышей по категориям', '🖱️')}
      ${cells.length ? `<section class="info-box"><div class="info-text"><p>${cells.map(c => rich(c, true)).join('<br>')}</p></div></section>` : ''}
      <div class="mouse-grid">${cats.map(k => `
        <section class="mouse-cat">
          <h3><span>${icons[k.name] || '🖱️'}</span>${esc(k.name)}</h3>
          <div class="muted small">${esc(desc[k.name] || '')}</div>
          <ol>${k.mice.map(m => {
            const L = cleanLinks(m);
            const parts = m.t.split('\n');
            const extra = parts.slice(1).join(' ');
            const main = L.length ? L.map(l => linkHtml([tidy(l[0].split('\n')[0]), l[1]])).join(' / ') : esc(parts[0]);
            return `<li>${main}${extra ? ` <span class="tag">${esc(extra.replace(/[()]/g, ''))}</span>` : ''}</li>`;
          }).join('')}</ol>
        </section>`).join('')}
      </div>`;
  }

  /* --- CustomOS --- */
  function osPage() {
    const tab = 'os';
    const parsed = parseSheet(D[tab] || []);
    const sec = parsed.sections[0];
    const best = [];
    let bestTitle = '';
    const infoRows = [];
    for (const row of parsed.pre) {
      const m = rowMap(row);
      if (m[5] && /^BEST OS/i.test(m[5].t)) { bestTitle = tidy(m[5].t); continue; }
      if (m[5] && m[5].l && m[8]) { best.push({ name: m[5], desc: m[8] }); continue; }
      infoRows.push(row);
    }
    const its = sec.entries.filter(e => e.type === 'item').map(e => e.item);
    app.innerHTML = `
      ${pageHead('CustomOS', 'Кастомные сборки и плейбуки Windows для минимальной задержки', '💻')}
      ${infoBlock(infoRows)}
      ${best.length ? `<section class="best-os"><h2 class="section-title">⭐ ${esc(bestTitle || 'Лучшие')}</h2>
        <div class="best-grid">${best.map(b => `<div class="best-card">
          <div class="best-name">${rich(b.name, true)}</div><div class="muted">${rich(b.desc, true)}</div></div>`).join('')}</div></section>` : ''}
      ${Legend()}
      ${its.length ? `<div class="os-list">${its.map(it => {
        const id = register(it);
        const c = k => tidy(it.cells[k] && it.cells[k].t);
        return `<div class="os-card rec-border-${it.recK}" data-item="${id}" tabindex="0">
          <div class="os-score">${recBadge(it.rec) || '<span class="rec">—</span>'}</div>
          <div class="os-main">
            <div class="os-name">${esc(it.name)} <span class="tag">${esc(c('Версия'))}</span> <span class="tag ${c('Тип') === 'ISO' ? 'iso' : 'pb'}">${esc(c('Тип'))}</span></div>
            <div class="muted">${it.note ? rich(it.note, true) : ''}</div>
          </div>
          <div class="os-act">${buyLinks(it.buy, 'btn sm')}</div>
        </div>`;
      }).join('')}</div>` : empty()}`;
  }

  /* --- Главная (быстрое меню) --- */
  function menuPage() {
    const rows = D.menu || [];
    const hi = rows.findIndex(r => r.some(c => c.t === 'Сегмент'));
    const quickTitle = tidy(rows[0] && rows[0][0] && rows[0][0].t) || 'Magnetic Keyboard For GD';
    const formats = hi >= 0 ? rows[hi].filter(c => c.c > 0 && c.c < 12) : [];
    const segments = [];
    const categories = [], credits = [];
    let socials = [];
    rows.forEach((row, ri) => {
      for (const cell of row) {
        if (cell.c === 12 && cell.l) categories.push(cleanLinks(cell)[0]);
        if (cell.c >= 16 && !cell.t.startsWith('↑')) credits.push(tidy(cell.t));
      }
      if (row.some(c => /Discord/i.test(c.t) && c.l)) socials = row.flatMap(cleanLinks);
      if (ri <= hi || hi < 0) return;
      if (row.some(c => /Discord/i.test(c.t))) return;
      const m = rowMap(row);
      const hasProducts = formats.some(f => m[f.c]);
      if (m[0] && formats.length) segments.push({ name: tidy(m[0].t), cells: {} });
      const seg = segments[segments.length - 1];
      if (!seg || !hasProducts) return;
      for (const f of formats) if (m[f.c]) (seg.cells[f.c] = seg.cells[f.c] || []).push(m[f.c]);
    });

    const productHtml = cell => {
      const L = cleanLinks(cell).filter(l => l[0] !== 'ссылка');
      if (!L.length) return tidy(cell.t) === '-' ? '<span class="muted">—</span>' : `<span>${esc(tidy(cell.t))}</span>`;
      return L.map(l => linkHtml(l, 'prod')).join('');
    };
    const segIcons = ['🏆', '💎', '💰', '📡'];
    const catIcons = { keyboards: '⌨️', switches: '🔩', monitors: '🖥️', os: '💻', mouse: '🖱️' };
    const catNames = { keyboards: 'Тир-лист клавиатур', switches: 'Тир-лист свитчей', monitors: 'Мониторы', os: 'CustomOS', mouse: 'Мыши' };
    const kbCount = (D.keyboards || []).filter(r => r.length > 4 && /^[SABCDF]/.test((r[0] || {}).t || '') && r[0].c === 0).length;
    const swCount = (D.switches || []).filter(r => r.length > 3 && /^[SABCDF]/.test((r[0] || {}).t || '') && r[0].c === 0).length;

    app.innerHTML = `
      <section class="hero">
        <div class="hero-text">
          <div class="eyebrow">Geometry Dash · Девайсы</div>
          <h1>GD Device Guide</h1>
          <p>Тир-лист и гайд по выбору девайсов для Geometry Dash: магнитные клавиатуры, свитчи, мониторы, мыши и кастомные Windows.</p>
          <div class="hero-stats">
            <div><b>${kbCount}</b><span>клавиатур</span></div>
            <div><b>${swCount}</b><span>свитчей</span></div>
            <div><b>${categories.length}</b><span>разделов</span></div>
          </div>
          <div class="hero-cta"><a class="btn" href="#keyboards">Клавиатуры →</a><a class="btn ghost" href="#monitors">Мониторы</a><a class="btn ghost" href="#mouse">Мыши</a></div>
        </div>
        <div class="hero-art" aria-hidden="true">
          ${['SS+', 'SS', 'S', 'A', 'B'].map((t, i) => `<div class="art-row" style="--tc:${tierColor(t)};--d:${i * 80}ms"><span>${t}</span><i></i><i></i><i></i>${i < 3 ? '<i></i>' : ''}</div>`).join('')}
        </div>
      </section>

      <h2 class="section-title">⚡ Быстрый выбор — ${esc(quickTitle)}</h2>
      <div class="table-wrap"><table class="quick">
        <thead><tr><th>Сегмент</th>${formats.map(f => `<th>${esc(f.t)}</th>`).join('')}</tr></thead>
        <tbody>${segments.map((s, i) => `<tr><th><span class="seg-ico">${segIcons[i] || '•'}</span>${esc(s.name)}</th>
          ${formats.map(f => `<td data-label="${esc(f.t)}">${(s.cells[f.c] || []).map(productHtml).join('') || '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div>

      <h2 class="section-title">📚 Категории</h2>
      <div class="cat-grid">${categories.map(l => {
        const key = fixHref(l[1]).slice(1);
        return `<a class="cat-card" href="#${key}"><span class="cat-ico">${catIcons[key] || '📄'}</span>
          <b>${esc(catNames[key] || l[0])}</b><span class="muted small">${esc(l[0])}</span></a>`;
      }).join('')}</div>

      <div class="two-col">
        <section class="panel"><h3>👥 Редакторы таблицы</h3><ul class="credits">${credits.map(c => `<li>${esc(c)}</li>`).join('')}</ul></section>
        <section class="panel"><h3>🔗 Сообщество</h3><div class="socials">${socials.map(l => linkHtml(l, 'social')).join('')}</div></section>
      </div>`;
  }

  /* ---------- роутинг ---------- */
  const app = $('#app');
  const PAGES = {
    menu: menuPage,
    keyboards: () => tierPage('keyboards', {
      title: 'Тир-лист магнитных клавиатур', emoji: '⌨️',
      sub: 'Проверены на одинаковых настройках со свитчами из A–SS+ тира и протестированы в GD',
      meta: ['Формат', 'Стоковые свитчи'], formatField: 'Формат', formatsLabel: 'Формат',
      skipInfo: ['Тирлист актуален', 'Обозначение оценок']
    }),
    switches: () => tierPage('switches', {
      title: 'Тир-лист магнитных свитчей', emoji: '🔩',
      sub: 'Тиры выставлены исходя из того, как хорошо свитч чувствуется в GD',
      meta: ['Ход свитча', 'Сила нажатия'], formatField: 'Ход свитча', formatsLabel: 'Ход',
      formatsFrom: items => [...new Set(items.map(i => tidy(i.cells['Ход свитча'] && i.cells['Ход свитча'].t)).filter(Boolean))].sort(),
      skipInfo: ['Тирлист актуален', 'Тиры выставлены']
    }),
    monitors: monitorsPage,
    mouse: mousePage,
    os: osPage
  };

  let currentTab = 'menu';
  const synced = new Set();

  function parseCSV(text) {
    const rows = [];
    let row = [], val = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"' && text[i + 1] === '"') { val += '"'; i++; }
        else if (ch === '"') inQ = false;
        else val += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(val); val = ''; }
        else if (ch === '\r') { if (text[i + 1] === '\n') i++; row.push(val); rows.push(row); row = []; val = ''; }
        else if (ch === '\n') { row.push(val); rows.push(row); row = []; val = ''; }
        else val += ch;
      }
    }
    if (val || row.length) { row.push(val); rows.push(row); }
    return rows;
  }

  function mergeLiveCsv(tab, csvText, visibleSet) {
    const oldRows = D[tab] || [];
    const byRowCol = new Map(), byColText = new Map();
    for (const r of oldRows) {
      const rk = r.slice(0, 2).map(c => tidy(c.t)).join('|');
      for (const c of r) {
        if (!c.l && !(c.rs > 1)) continue;
        const meta = { l: c.l, rs: c.rs };
        if (rk) byRowCol.set(`${rk}::${c.c}`, meta);
        byColText.set(`${c.c}::${tidy(c.t)}`, meta);
      }
    }
    const out = [];
    for (const raw of parseCSV(csvText)) {
      const c0 = tidy(raw[0] || ''), c1 = unwrap(raw[1] || '');
      if (visibleSet && /^[SABCDF]/.test(c0) && c1 && !visibleSet.has(`${c0}|${c1}`)) continue;
      const rk = raw.slice(0, 2).map(tidy).join('|');
      const cells = [];
      raw.forEach((v, c) => {
        const t = v.replace(/\t/g, ' ').trim();
        if (!t) return;
        const cell = { c, t };
        const m = (rk && byRowCol.get(`${rk}::${c}`)) || byColText.get(`${c}::${tidy(t)}`);
        if (m) {
          if (m.l) cell.l = m.l;
          if (m.rs > 1) cell.rs = m.rs;
        }
        cells.push(cell);
      });
      out.push(cells);
    }
    return out;
  }

  function fetchVisibleSet(gid) {
    return new Promise(resolve => {
      const cbName = '__gviz_' + gid + '_' + Math.random().toString(36).slice(2, 7);
      const s = document.createElement('script');
      const done = res => { delete window[cbName]; s.remove(); resolve(res); };
      const timer = setTimeout(() => done(null), 5000);
      window[cbName] = data => {
        clearTimeout(timer);
        try {
          const set = new Set();
          for (const r of (data && data.table && data.table.rows) || []) {
            const c = r.c || [];
            const v0 = c[0] && (c[0].f || c[0].v);
            const v1 = c[1] && (c[1].f || c[1].v);
            if (v0 && v1) set.add(`${tidy(String(v0))}|${unwrap(String(v1))}`);
          }
          done(set.size ? set : null);
        } catch (_) { done(null); }
      };
      s.onerror = () => { clearTimeout(timer); done(null); };
      s.src = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?gid=${gid}&headers=1&tqx=responseHandler:${cbName}`;
      document.head.appendChild(s);
    });
  }

  async function syncTab(tab) {
    if (synced.has(tab) || !TAB_GID[tab] || location.protocol === 'file:') return;
    synced.add(tab);
    try {
      const [res, vis] = await Promise.all([
        fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${TAB_GID[tab]}`, { cache: 'no-store' }),
        (tab === 'keyboards' || tab === 'switches') ? fetchVisibleSet(TAB_GID[tab]) : Promise.resolve(null)
      ]);
      if (!res.ok) return;
      const csv = await res.text();
      if (!csv || csv.trim().startsWith('<')) return;
      D[tab] = mergeLiveCsv(tab, csv, vis);
      const now = new Date();
      $('#updated').textContent = `live (${now.toTimeString().slice(0, 5)})`;
      if (currentTab === tab && !$('.detail-row', app)) {
        items.length = 0;
        PAGES[tab]();
      }
    } catch (_) { /* offline/blocked fallback to sheets.js */ }
  }

  function route() {
    let tab = location.hash.replace('#', '').split('?')[0];
    if (tab.startsWith('gid=')) tab = GID[tab.slice(4)] || 'menu';
    if (!TABS.includes(tab)) tab = 'menu';
    currentTab = tab;
    $$('#tabs a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
    document.body.classList.remove('nav-open');
    closeModal();
    hideTip();
    PAGES[tab]();
    window.scrollTo({ top: 0 });
    syncTab(tab);
  }

  $('#burger').addEventListener('click', () => document.body.classList.toggle('nav-open'));
  $('#updated').textContent = window.SHEET_UPDATED || '—';
  window.addEventListener('hashchange', route);
  route();
})();
