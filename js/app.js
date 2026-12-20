(() => {
  'use strict';

  const SHEET_ID = '1eRew9GtZz_gpvAuEocC12j8iXREsZ4kCTB9Gz69xFm4';
  const SHEET_ID_EN = '1KcFrx61sztRZNOoZAXz96EggUBBGZgjDDww-ZnIx7jw';
  const D_RU = window.SHEET_DATA || {};
  const D_EN = window.SHEET_DATA_EN || {};
  const EN = window.GD_EN || {};
  let lang = 'ru';
  try { if (localStorage.getItem('gd_lang') === 'en') lang = 'en'; } catch (e) {}
  const isEn = () => lang === 'en';
  const curData = () => (isEn() && Object.keys(D_EN).length ? D_EN : D_RU);
  const activeSheetId = () => (isEn() ? SHEET_ID_EN : SHEET_ID);
  const trCol = name => (isEn() && EN.ui && EN.ui.cols && EN.ui.cols[name]) || name;
  const trChip = s => !isEn() ? s : String(s || '')
    .replace(/МГц/g, 'MHz')
    .replace(/МБ/g, 'MB')
    .replace(/начинка как у/gi, 'same internals as')
    .replace(/начинка от/gi, 'internals from')
    .replace(/чипов опроса датчиков/gi, 'sensor-polling chips')
    .replace(/USB трансивер/gi, 'USB transceiver');
  const toGlobalAli = u => u.replace(/^https?:\/\/aliexpress\.ru\/item\/(\d+\.html).*$/i, 'https://www.aliexpress.com/item/$1');
  const getBuyLinks = it => {
    const raw = it.buy || [];
    if (!isEn()) return raw;
    const cleaned = raw.filter(([, u]) => !/ozon\.|wildberries\.|avito\.|dns-shop\.|ali\.click/i.test(u)).map(([t, u]) => {
      const nu = toGlobalAli(u);
      return [/aliexpress/i.test(nu) ? 'AliExpress' : t, nu];
    });
    if (cleaned.length) return cleaned;
    return (EN.euBuy && EN.euBuy[it.name]) || [];
  };
  const getNoteHtml = it => {
    if (it.note && tidy(it.note)) {
      if (isEn() && /[а-яё]/i.test(it.note) && EN.notes && EN.notes[it.name]) return esc(EN.notes[it.name]);
      return rich(it.note, true);
    }
    if (isEn() && EN.notes && EN.notes[it.name]) return esc(EN.notes[it.name]);
    return '';
  };
  const GID = {
    '277518691': 'menu', '1270436232': 'keyboards', '1048614127': 'switches',
    '1088248121': 'monitors', '273261908': 'mouse', '42921253': 'os',
    '1220377562': 'menu', '1927623267': 'keyboards', '1191088382': 'switches',
    '759074310': 'monitors', '1330030079': 'mouse', '712563545': 'os'
  };
  const TAB_GID_RU = { menu: '277518691', keyboards: '1270436232', switches: '1048614127', monitors: '1088248121', mouse: '273261908', os: '42921253' };
  const TAB_GID_EN = { menu: '1220377562', keyboards: '1927623267', switches: '1191088382', monitors: '759074310', mouse: '1330030079', os: '712563545' };
  const activeTabGids = () => (isEn() ? TAB_GID_EN : TAB_GID_RU);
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
  const REC_LABEL_RU = { top: '👑 Шикарно', good: '🌟 Хорошо', meh: '➖ Не рекомендую', bad: '❌ Плохо', unknown: '❓ Нет оценки' };
  const REC_LABEL_EN = { top: '👑 Goated', good: '🌟 Solid', meh: '➖ Mid / Skip', bad: '❌ Trash / Avoid', unknown: '❓ Pending' };
  const recLabel = k => (isEn() ? REC_LABEL_EN : REC_LABEL_RU)[k] || '';

  /* ---------- парсинг табличных листов ---------- */
  const HEADER_FIRST = ['тир', 'модель', 'название', 'tier', 'monitor name', 'os name'];
  const ROLE = {
    tier: ['Тир', 'Tier', 'TIer'],
    name: ['Модель', 'Свитч', 'Название', 'Keyboard name', 'Switch', 'Monitor name', 'OS Name'],
    rec: ['Рекомендация', 'Оценка', 'Rating', 'rating'],
    price: ['Цена', 'Стоимость', 'Price', 'price'],
    buy: ['Купить', 'установить', 'Links', 'Buy', 'Download'],
    note: ['Примечание', 'заметка', 'Description', 'description', 'note']
  };

  function parseSheet(rows, { groups = false } = {}) {
    const pre = [];
    const sections = [];
    let cur = null, pendingIntro = [], noteSpan = null;
    rows.forEach((row, ri) => {
      if (!row.length) return;
      const m = rowMap(row);
      const first = m[0];
      if (first && HEADER_FIRST.includes(first.t.trim().toLowerCase()) && row.length >= 3) {
        const header = row.map(c => ({ c: c.c, name: c.t }));
        const roles = {};
        for (const [r, names] of Object.entries(ROLE)) {
          const h = header.find(h => names.some(n => n.toLowerCase() === h.name.trim().toLowerCase()));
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
      if (/^everglide su75 pro$/i.test(item.name)) {
        const nCell = get('name');
        const pCell = get('price');
        if (nCell) nCell.st = true;
        if (pCell) pCell.st = true;
      }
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
    const LINK_ORDER = ['weija', '0g0nek', 'my keyboard settings', 'version for an english', 'гайд на откат', 'laobaozi'];
    const linkRank = l => { const i = LINK_ORDER.findIndex(k => l[0].toLowerCase().includes(k)); return i === -1 ? 99 : i; };
    links.sort((a, b) => linkRank(a) - linkRank(b));
    const faqLabel = isEn() ? 'FAQ / Info' : 'FAQ / Описание';
    return `<section class="info-compact">
      <div class="info-bar">
        ${texts.length ? `<button class="chip faq-btn" type="button" data-faq aria-expanded="false">${faqLabel} <span>▾</span></button>` : ''}
        ${links.map(([t, u]) => linkHtml([t.replace(/0g0ne[ck]k?/gi, 'Weija'), u], 'chip link-chip')).join('')}
      </div>
      ${texts.length ? `<div class="info-box info-faq" hidden><div class="info-text">${texts.map(c => {
        if (isEn() && EN.infoSnippets) {
          const hit = EN.infoSnippets.find(([re]) => re.test(tidy(c.t)));
          if (hit) return `<p>${esc(hit[1])}</p>`;
        }
        return `<p>${rich(c, true)}</p>`;
      }).join('')}</div></div>` : ''}
    </section>`;
  }

  const Legend = () => {
    const items = isEn() && EN.ui ? EN.ui.legend : [['👑', 'Шикарно'], ['🌟', 'Хорошо'], ['➖', 'Не рекомендую'], ['❌', 'Плохо'], ['❓', 'Ждёт оценки']];
    return `<div class="legend">${items.map(([i, l]) => `<span>${i} ${esc(l)}</span>`).join('')}</div>`;
  };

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
    const tipEl = e.target.closest('[data-tip]');
    if (tipEl) {
      if (tipId === tipEl) return;
      tipId = tipEl;
      tip.innerHTML = `${tipEl.dataset.tipTitle ? `<div class="hover-tip-title">${esc(tipEl.dataset.tipTitle)}</div>` : ''}<div>${fmt(tipEl.dataset.tip)}</div>`;
      tip.hidden = false;
      placeTip(e.clientX, e.clientY);
      return;
    }
    if (e.target.closest('tr[data-item] a, tr[data-item] button, tr[data-item] td.col-chev')) {
      tipId = null; hideTip(); return;
    }
    const cmTd = e.target.closest('td[data-cm]');
    if (cmTd) {
      if (tipId === cmTd) return;
      tipId = cmTd;
      tip.innerHTML = `<div>${fmt(cmTd.dataset.cm)}</div>`;
      tip.hidden = false;
      placeTip(e.clientX, e.clientY);
      return;
    }
    const nameTd = e.target.closest('tr[data-item] td.name');
    if (!nameTd) { if (!e.target.closest('.hover-tip')) { tipId = null; hideTip(); } return; }
    const tr = nameTd.closest('tr[data-item]');
    if (!tr || tr.classList.contains('open')) { tipId = null; hideTip(); return; }
    const id = +tr.dataset.item;
    if (id === tipId) return;
    tipId = id;
    const it = items[id];
    if (!it || !it.note) { hideTip(); return; }
    tip.innerHTML = `<div>${getNoteHtml(it)}</div>`;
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
  const recBadge = r => r ? `<span class="rec rec-${recKind(r)}" title="${esc(recLabel(recKind(r)))}">${esc(r)}</span>` : '';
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
      .map(h => `<div class="kv"><dt>${esc(trCol(h.name))}</dt><dd>${h.name === r.note ? getNoteHtml(it) : rich(it.cells[h.name])}</dd></div>`).join('');
    const buys = getBuyLinks(it);
    $('#modal-body').innerHTML = `
      <div class="m-head">${tierBadge(it.tier)}<h3>${esc(it.name)}</h3>${recBadge(it.rec)}</div>
      <dl class="kvs">${rows}</dl>
      ${buys.length ? `<div class="m-buy">${buyLinks(buys, 'btn')}</div>` : ''}`;
    $('#modal').hidden = false;
    document.body.classList.add('no-scroll');
  }
  function closeModal() {
    const m = $('#modal');
    if (!m || m.hidden || m.classList.contains('closing')) return;
    m.classList.add('closing');
    document.body.classList.remove('no-scroll');
    setTimeout(() => {
      m.hidden = true;
      m.classList.remove('closing');
    }, 160);
  }
  function detailHtml(it) {
    const r = it.section.roles;
    const skip = new Set([r.tier, r.name, r.rec, r.buy].filter(Boolean));
    const fields = it.section.header
      .filter(h => !skip.has(h.name) && it.cells[h.name])
      .map(h => `<div class="dkv"><dt>${esc(trCol(h.name))}</dt><dd>${h.name === r.note ? getNoteHtml(it) : rich(it.cells[h.name], true)}</dd></div>`);
    const extra = (window.ITEM_DETAILS || {})[it.name] || {};
    if (extra.chip) fields.push(`<div class="dkv"><dt>${esc(isEn() ? (EN.ui?.detail?.chip || 'Chip / MCU') : 'Чип')}</dt><dd>${esc(trChip(extra.chip))}</dd></div>`);
    for (const h of it.section.header) {
      const cell = it.cells[h.name];
      if (cell && cell.cm) fields.push(`<div class="dkv"><dt>${esc(isEn() ? 'Note' : 'Заметка')}</dt><dd>${fmt(cell.cm)}</dd></div>`);
    }
    const buys = getBuyLinks(it);
    return `<div class="detail-box${extra.img ? ' has-img' : ''}">
      ${extra.img ? `<div class="detail-img"><img src="${esc(extra.img)}" alt="${esc(it.name)}" loading="lazy"></div>` : ''}
      <div class="detail-body">
        <div class="detail-head">${tierBadge(it.tier)}<strong>${esc(it.name)}</strong>${recBadge(it.rec)}</div>
        ${extra.desc ? `<p class="detail-desc">${esc(extra.desc)}</p>` : ''}
        <dl class="detail-kvs">${fields.join('')}</dl>
        ${buys.length ? `<div class="detail-buy">${buyLinks(buys, 'btn sm')}</div>` : ''}
      </div>
    </div>`;
  }

  function toggleRow(tr) {
    const next = tr.nextElementSibling;
    if (next && next.classList.contains('detail-row')) {
      tr.classList.remove('open');
      if (!next.classList.contains('closing')) {
        next.classList.add('closing');
        setTimeout(() => { if (next.parentNode) next.remove(); }, 180);
      }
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
    const faq = e.target.closest('[data-faq]');
    if (faq) {
      const box = faq.closest('.info-compact')?.querySelector('.info-faq');
      if (box) {
        box.hidden = !box.hidden;
        faq.setAttribute('aria-expanded', String(!box.hidden));
        faq.classList.toggle('on', !box.hidden);
        const sp = faq.querySelector('span');
        if (sp) sp.textContent = box.hidden ? '▾' : '▴';
      }
      return;
    }
    if (e.target.closest('[data-close]')) {
      if (!e.target.closest('button') && $('.ee-box') && Date.now() - eeOpenedAt < 1500) return;
      return closeModal();
    }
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

  function renderTable(section, { fit = false } = {}) {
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
              const linkCls = /^(Софт|Software)$/i.test(h.name) ? 'soft-link' : 'mini-buy';
              if (h.name === section.roles.buy || (isEn() && onlyLinks(c) && !/^(Софт|Software)$/i.test(h.name))) {
                const bl = getBuyLinks(it);
                v = bl.length ? buyLinks(bl, linkCls) : (isEn() ? '<span class="muted">—</span>' : buyLinks(cleanLinks(c), linkCls));
              } else {
                v = h.name === section.roles.rec ? recBadge(c.t) : (onlyLinks(c) ? buyLinks(cleanLinks(c), linkCls) : rich(c, true));
              }
              if (c.rs > 1) {
                const eff = Math.min(c.rs, items.length - idx);
                if (eff > 1) { spanLeft[h.name] = eff - 1; rsAttr = ` rowspan="${eff}"`; }
              }
            }
            const cmAttr = c && c.cm ? ` data-cm="${esc(c.cm)}" data-cm-title="${esc(it.name + ' · ' + trCol(h.name))}"` : '';
            return `<td class="${k}${c && c.st ? ' strike' : ''}${c && c.cm ? ' has-cm' : ''}"${rsAttr}${cmAttr}>${v}</td>`;
          }).join('')}
          <td class="col-chev"><span class="chev" aria-hidden="true"></span></td>
        </tr>`;
      }).join('');
    };
    const span = cols.length + (section.roles.tier ? 1 : 0) + 1;
    let prevTier = null;
    const body = blocks.map(b => {
      if (b.type === 'note') {
        let noteHtml = rich(b.cell, true);
        if (isEn() && EN.infoSnippets) {
          const hit = EN.infoSnippets.find(([re]) => re.test(tidy(b.cell.t)));
          if (hit) noteHtml = esc(hit[1]);
        }
        return `<tr class="note-row"><td colspan="${span}"><div class="note">${noteHtml}</div></td></tr>`;
      }
      if (b.type === 'group') return `<tr class="group-row"><td colspan="${span}">${esc(b.text)}</td></tr>`;
      const tierChanged = prevTier !== null && prevTier !== b.tier;
      prevTier = b.tier;
      const gap = tierChanged ? `<tr class="tier-gap" style="--tc:${tierColor(b.tier)}"><td colspan="${span}"></td></tr>` : '';
      return gap + renderItems(b.items);
    }).join('');
    return {
      count,
      html: `<div class="table-wrap${fit ? ' fit' : ''}"><table class="tbl">
        <thead><tr>${section.roles.tier ? `<th>${esc(trCol('Тир'))}</th>` : ''}${cols.map(h => `<th>${esc(trCol(h.name))}</th>`).join('')}<th class="col-chev"></th></tr></thead>
        <tbody>${body}</tbody></table></div>`
    };
  }

  /* ---------- страницы ---------- */
  const pageHead = (title, sub, emoji) => `<div class="page-head"><div class="page-emoji">${emoji}</div><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div></div>`;
  const empty = () => `<div class="empty">${esc(isEn() ? EN.ui.empty : 'Ничего не найдено 😔 Попробуйте изменить фильтры.')}</div>`;

  function tierPage(tab, { title, sub, emoji, skipInfo, pendingTitle }) {
    const parsed = parseSheet(curData()[tab] || []);
    const sections = parsed.sections;
    const main = sections[sections.length - 1];
    const pending = sections.length > 1 ? sections.slice(0, -1) : [];

    let html = '';
    for (const sec of pending) {
      const r = renderTable(sec);
      if (!r.count) continue;
      const intro = sec.intro.filter(c => !/^Тирлист актуален/.test(c.t));
      html += `<section class="pending">
        <h2>⏳ ${esc(isEn() ? EN.ui.pendingTitle : (pendingTitle || 'Скамья ожидания'))}</h2>
        ${intro.map(c => {
          if (isEn() && EN.infoSnippets) {
            const hit = EN.infoSnippets.find(([re]) => re.test(tidy(c.t)));
            if (hit) return `<p class="muted">${esc(hit[1])}</p>`;
          }
          return `<p class="muted">${rich(c, true)}</p>`;
        }).join('')}
        ${r.html}</section>`;
    }
    const r = renderTable(main, { fit: tab === 'switches' });
    if (pending.length && r.count) html += `<h2 class="section-title">🏆 ${esc(isEn() ? EN.ui.mainTierTitle : 'Основной тир-лист')}</h2>`;
    else if (!pending.length) {
      const intro = main.intro.filter(c => !/^Тирлист актуален/.test(c.t));
      html += intro.map(c => `<p class="muted">${rich(c, true)}</p>`).join('');
    }
    html += r.count ? r.html : '';

    const content = `
      ${pageHead(title, sub, emoji)}
      ${infoBlock(parsed.pre, { skip: skipInfo || [] })}
      ${Legend()}
      ${html || empty()}`;
    app.innerHTML = tab === 'switches' ? `<div class="narrow-page">${content}</div>` : content;
  }

  /* --- Мониторы --- */
  function monitorsPage() {
    const tab = 'monitors';
    const parsed = parseSheet(curData()[tab] || [], { groups: true });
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
      const gTitle = g.title ? g.title.replace(/\s+/g, ' ').trim() : '';
      return `<section class="mon-group">
        ${gTitle ? `<h2 class="section-title">${esc(isEn() && EN.groups && EN.groups[gTitle] ? EN.groups[gTitle] : g.title)}</h2>` : ''}
        ${renderTable(groupSec, { fit: true }).html}
      </section>`;
    }).join('');

    app.innerHTML = `<div class="narrow-page">
      ${pageHead(isEn() ? EN.ui.monTitle : 'Мониторы', isEn() ? EN.ui.monSub : 'Лучшие мониторы для GD — от бюджетных IPS до 720 Гц OLED', '🖥️')}
      ${infoBlock(parsed.pre)}
      ${html || empty()}</div>`;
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
    const rows = curData().mouse || [];
    const hi = rows.findIndex(r => r.some(c => c.t === 'Best Performance'));
    const header = hi >= 0 ? rows[hi] : [];
    const cats = header.map(h => ({ c: h.c, name: h.t, mice: [] }));
    for (const row of rows.slice(hi + 1)) for (const cell of row) {
      const cat = cats.find(k => k.c === cell.c);
      if (cat) cat.mice.push(cell);
    }
    const icons = { 'Best Performance': '🏆', 'Ergo': '🖐️', 'Price/Quality': '💸', 'Fingertipe': '☝️', 'Magnetic': '🧲' };
    const desc = isEn() && EN.mouseDescs ? EN.mouseDescs : { 'Best Performance': 'Лучшие по производительности', 'Ergo': 'Эргономичные', 'Price/Quality': 'Цена/качество', 'Fingertipe': 'Для фингертип-хвата', 'Magnetic': 'С магнитными кнопками' };
    const cells = rows.slice(0, Math.max(hi, 0)).flat();
    app.innerHTML = `
      ${pageHead(isEn() ? EN.ui.mouseTitle : 'Мыши', isEn() ? EN.ui.mouseSub : 'Подборка мышей по категориям', '🖱️')}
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
    const parsed = parseSheet(curData()[tab] || []);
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
      ${pageHead(isEn() ? EN.ui.osTitle : 'CustomOS', isEn() ? EN.ui.osSub : 'Кастомные сборки и плейбуки Windows для минимальной задержки', '💻')}
      ${infoBlock(infoRows)}
      ${best.length ? `<section class="best-os"><h2 class="section-title">⭐ ${esc(isEn() ? EN.ui.bestOsTitle : (bestTitle || 'Лучшие'))}</h2>
        <div class="best-grid">${best.map(b => `<div class="best-card">
          <div class="best-name">${rich(b.name, true)}</div><div class="muted">${rich(b.desc, true)}</div></div>`).join('')}</div></section>` : ''}
      ${Legend()}
      ${its.length ? `<div class="os-list">${its.map(it => {
        const id = register(it);
        const c = k => tidy(it.cells[k] && it.cells[k].t);
        const ver = c('Версия') || c('version');
        const typ = c('Тип') || c('type');
        return `<div class="os-card rec-border-${it.recK}" data-item="${id}" tabindex="0">
          <div class="os-score">${recBadge(it.rec) || '<span class="rec">—</span>'}</div>
          <div class="os-main">
            <div class="os-name">${esc(it.name)} <span class="tag">${esc(ver)}</span> <span class="tag ${typ === 'ISO' ? 'iso' : 'pb'}">${esc(typ)}</span></div>
            <div class="muted">${it.note ? rich(it.note, true) : ''}</div>
          </div>
          <div class="os-act">${buyLinks(it.buy, 'btn sm')}</div>
        </div>`;
      }).join('')}</div>` : empty()}`;
  }

  /* --- Главная (быстрое меню) --- */
  function menuPage() {
    const data = curData();
    const rows = data.menu || [];
    const hi = rows.findIndex(r => r.some(c => /^(Сегмент|Keyboard size)$/i.test(c.t)));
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

    const isStrike = name => {
      if (!name) return false;
      const n = tidy(name).toLowerCase();
      return /geonworks venom tkl/i.test(n);
    };

    const productHtml = cell => {
      const L = cleanLinks(cell).filter(l => l[0] !== 'ссылка');
      if (!L.length) return tidy(cell.t) === '-' ? '<span class="muted">—</span>' : cell.t.split('\n').map(s => tidy(s)).filter(Boolean).map(s => `<span class="prod${(cell.st || isStrike(s)) ? ' strike' : ''}">${esc(s)}</span>`).join('');
      return L.map(([t, u]) => {
        const cls = (cell.st || isStrike(t)) ? 'prod strike' : 'prod';
        if (!isEn()) return linkHtml([t, u], cls);
        const eu = EN.euBuy && Object.entries(EN.euBuy).find(([k]) => k.toLowerCase().includes(t.toLowerCase()) || t.toLowerCase().includes(k.toLowerCase()));
        const nu = eu ? eu[1][0][1] : (!/ozon\.|wildberries\.|avito\./i.test(u) ? toGlobalAli(u) : '#keyboards');
        return linkHtml([t, nu], cls);
      }).join('');
    };
    const segIcons = ['🏆', '💎', '💰', '📡'];
    const catIcons = { keyboards: '⌨️', switches: '🔩', monitors: '🖥️', os: '💻', mouse: '🖱️' };
    const catNames = isEn() && EN.ui ? EN.ui.catNames : { keyboards: 'Тир-лист клавиатур', switches: 'Тир-лист свитчей', monitors: 'Мониторы', os: 'CustomOS', mouse: 'Мыши' };
    const kbCount = (data.keyboards || []).filter(r => r.length > 4 && /^[SABCDF]/.test((r[0] || {}).t || '') && r[0].c === 0).length;
    const swCount = (data.switches || []).filter(r => r.length > 3 && /^[SABCDF]/.test((r[0] || {}).t || '') && r[0].c === 0).length;

    if (isEn()) {
      if (!credits.some(c => /rain/i.test(c))) credits.push('Rain (Main translator)');
      if (!credits.some(c => /wesker/i.test(c))) credits.push('WESKER (English list editor)');
    }

    const AVATARS = {
      itzdovi: 'https://raw.githubusercontent.com/vpnsvpns/random_tests/main/ItzDoVi.jpg',
      mochinushi: 'https://raw.githubusercontent.com/vpnsvpns/gmd-device-guide/main/mochinushi.jpg',
      weija: 'https://raw.githubusercontent.com/vpnsvpns/gmd-device-guide/main/0g0neck.jpg',
      '0g0neck': 'https://raw.githubusercontent.com/vpnsvpns/gmd-device-guide/main/0g0neck.jpg',
      rain: 'https://raw.githubusercontent.com/vpnsvpns/random_tests/main/rain.jpg',
      wesker: 'https://raw.githubusercontent.com/vpnsvpns/random_tests/main/Wesker.jpg'
    };
    const CONTACTS = {
      itzdovi: { title: 'ItzDoVi', text: 'tg - @ItzDoVi30\nds - itzdovi' }
    };
    const creditHtml = c => {
      c = c.replace(/0g0ne[ck]k?/gi, 'Weija');
      const key = Object.keys(AVATARS).find(k => c.toLowerCase().includes(k));
      const ava = key ? `<img class="credit-ava" src="${AVATARS[key]}" alt="">` : '';
      const m = /^(.+?)\s*\(([^)]+)\)$/.exec(c);
      let role = m ? (isEn() && EN.ui.editorRoles[m[2]] ? EN.ui.editorRoles[m[2]] : m[2]) : '';
      if (role) role = role.charAt(0).toUpperCase() + role.slice(1);
      const label = m ? `<b>${esc(m[1])}</b><span class="muted small">${esc(role)}</span>` : `<b>${esc(c)}</b>`;
      const ct = key && CONTACTS[key] ? ` data-tip-title="${esc(CONTACTS[key].title)}" data-tip="${esc(CONTACTS[key].text)}" tabindex="0"` : '';
      const ee = key === 'itzdovi' ? ' data-easter="itzdovi"' : '';
      return `<li${ct}${ee}>${ava}<div class="credit-info">${label}</div></li>`;
    };

    const SOC_ICONS = {
      discord: '<svg class="soc-ico" viewBox="0 0 24 24" fill="#5865F2" aria-hidden="true"><path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.7 1.4a18.3 18.3 0 0 0-5.4 0L8.6 3a19.8 19.8 0 0 0-4.9 1.4C.6 9-.2 13.5.2 18a20 20 0 0 0 6.1 3l1.3-2.1c-.7-.3-1.4-.6-2-.9l.5-.4a14.2 14.2 0 0 0 11.8 0l.5.4c-.6.3-1.3.6-2 .9l1.3 2.1a20 20 0 0 0 6.1-3c.5-5.2-.8-9.7-3.5-13.6zM8 15.2c-1.2 0-2.1-1.1-2.1-2.4S6.8 10.4 8 10.4s2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4zm8 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4z"/></svg>',
      telegram: '<svg class="soc-ico" viewBox="0 0 24 24" fill="#2AABEE" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm4.9 6.8-1.6 7.7c-.1.5-.5.7-.9.4l-2.6-1.9-1.2 1.2c-.1.1-.3.3-.6.3l.2-2.7 4.9-4.4c.2-.2 0-.3-.3-.1l-6 3.8-2.6-.8c-.6-.2-.6-.6.1-.8l10.2-3.9c.5-.2.9.1.7.8z"/></svg>',
      youtube: '<svg class="soc-ico" viewBox="0 0 24 24" fill="#FF0033" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.2 31.2 0 0 0 0 12a31.2 31.2 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.2 31.2 0 0 0 24 12a31.2 31.2 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>',
      boosty: '<svg class="soc-ico" viewBox="0 0 24 24" fill="#F15F2C" aria-hidden="true"><path d="M2.661 14.337 6.801 0h6.362L11.88 4.444l-.038.077-3.378 11.733h3.15c-1.321 3.289-2.35 5.867-3.086 7.733-5.816-.063-7.442-4.228-6.02-9.155M8.554 24l7.67-11.035h-3.25l2.83-7.073c4.852.508 7.137 4.33 5.791 8.952C20.16 19.81 14.344 24 8.68 24h-.127z"/></svg>',
      sheets: '<svg class="soc-ico" viewBox="0 0 24 24" fill="#34A853" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm4 18H6V4h7v5h5v11zm-9-7h6v2H9v-2zm0 4h6v2H9v-2zm0-8h3v2H9V9z"/></svg>'
    };
    const sheetUrl = isEn()
      ? 'https://docs.google.com/spreadsheets/d/1KcFrx61sztRZNOoZAXz96EggUBBGZgjDDww-ZnIx7jw/edit'
      : 'https://docs.google.com/spreadsheets/d/1eRew9GtZz_gpvAuEocC12j8iXREsZ4kCTB9Gz69xFm4/edit';
    const sheetLabel = 'Classic spreadsheet';
    let allSocials = socials.some(([, u]) => /boosty\.to/i.test(u))
      ? [...socials]
      : [...socials, ['Boosty', 'https://boosty.to/itzdovi']];
    if (!allSocials.some(([, u]) => /docs\.google\.com\/spreadsheets/i.test(u))) {
      allSocials.push([sheetLabel, sheetUrl]);
    }
    const socialHtml = ([t, u]) => {
      const h = fixHref(u), s = (t + ' ' + u).toLowerCase();
      const ico = /discord/.test(s) ? SOC_ICONS.discord : /t\.me|telegram/.test(s) ? SOC_ICONS.telegram : /youtu/.test(s) ? SOC_ICONS.youtube : /boosty/.test(s) ? SOC_ICONS.boosty : /docs\.google\.com\/spreadsheets/.test(s) ? SOC_ICONS.sheets : '';
      return `<a class="social" href="${esc(h)}"${linkAttrs(h)}>${ico}<span>${esc(t)}</span></a>`;
    };

    app.innerHTML = `
      <section class="hero">
        <div class="hero-text">
          <div class="vibe-note">${isEn() ? 'This site was <s>made</s> vibecoded by prih0dk005' : 'Этот сайт <s>сделал</s> навайбкодил prih0dk005'}</div>
          <h1>GD Device Guide</h1>
          <p>${esc(isEn() ? EN.ui.heroDesc : 'Тир-лист и гайд по выбору девайсов для Geometry Dash: магнитные клавиатуры, свитчи, мониторы, мыши и кастомные Windows.')}</p>
          <div class="hero-stats">
            <div><b>${kbCount}</b><span>${esc(isEn() ? EN.ui.stats.kb : 'клавиатур')}</span></div>
            <div><b>${swCount}</b><span>${esc(isEn() ? EN.ui.stats.sw : 'свитчей')}</span></div>
            <div><b>${categories.length}</b><span>${esc(isEn() ? EN.ui.stats.sec : 'разделов')}</span></div>
          </div>
          <div class="hero-cta"><a class="btn" href="#keyboards">${esc(isEn() ? EN.ui.cta.kb : 'Клавиатуры →')}</a><a class="btn ghost" href="#switches">${esc(isEn() ? EN.ui.cta.sw : 'Свитчи')}</a><a class="btn ghost" href="#monitors">${esc(isEn() ? EN.ui.cta.mon : 'Мониторы')}</a><a class="btn ghost" href="#mouse">${esc(isEn() ? EN.ui.cta.mouse : 'Мыши')}</a><a class="btn ghost" href="#os">${esc(isEn() ? EN.ui.cta.os : 'CustomOS')}</a></div>
        </div>
        <div class="hero-side">
          <section class="panel"><h3>👥 ${esc(isEn() ? EN.ui.editors : 'Редакторы таблицы')}</h3><ul class="credits${credits.length > 3 ? ' five' : ''}">${credits.map(creditHtml).join('')}</ul></section>
          <section class="panel"><h3>🔗 ${esc(isEn() ? EN.ui.community : 'Сообщество')}</h3><div class="socials">${allSocials.map(socialHtml).join('')}</div></section>
        </div>
      </section>

      <h2 class="section-title">⚡ ${esc(isEn() ? EN.ui.quickTitle : 'Быстрый выбор клавиатур')}</h2>
      <div class="table-wrap"><table class="quick">
        <thead><tr><th>${esc(isEn() ? EN.ui.segment : 'Сегмент')}</th>${formats.map(f => `<th>${esc(f.t)}</th>`).join('')}</tr></thead>
        <tbody>${segments.map((s, i) => `<tr><th><span class="seg-ico">${segIcons[i] || '•'}</span>${esc(isEn() && EN.segments[s.name] ? EN.segments[s.name] : s.name)}</th>
          ${formats.map(f => `<td data-label="${esc(f.t)}">${(s.cells[f.c] || []).map(productHtml).join('') || '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div>`;
  }

  /* ---------- роутинг ---------- */
  const app = $('#app');
  const PAGES = {
    menu: menuPage,
    keyboards: () => tierPage('keyboards', {
      title: isEn() ? EN.ui.kbTitle : 'Тир-лист магнитных клавиатур', emoji: '⌨️',
      sub: isEn() ? EN.ui.kbSub : 'Проверены на одинаковых настройках со свитчами из A–SS+ тира и протестированы в GD',
      meta: ['Формат', 'Стоковые свитчи'], formatField: 'Формат', formatsLabel: 'Формат',
      skipInfo: ['Тирлист актуален', 'Обозначение оценок']
    }),
    switches: () => tierPage('switches', {
      title: isEn() ? EN.ui.swTitle : 'Тир-лист магнитных свитчей', emoji: '🔩',
      sub: isEn() ? EN.ui.swSub : 'Тиры выставлены исходя из того, как хорошо свитч чувствуется в GD',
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

  function mergeLiveCsv(dataObj, tab, csvText, visibleSet) {
    const oldRows = dataObj[tab] || [];
    const byRowCol = new Map(), byColText = new Map();
    for (const r of oldRows) {
      const rk = r.slice(0, 2).map(c => tidy(c.t)).join('|');
      for (const c of r) {
        if (!c.l && !(c.rs > 1) && !c.st && !c.cm) continue;
        const meta = { l: c.l, rs: c.rs, st: c.st, cm: c.cm };
        if (rk) byRowCol.set(`${rk}::${c.c}`, meta);
        byColText.set(`${c.c}::${tidy(c.t)}`, meta);
      }
    }
    const out = [];
    for (const raw of parseCSV(csvText)) {
      const c0 = tidy(raw[0] || ''), c1 = unwrap(raw[1] || '');
      const keepHidden = /^everglide su75 pro$/i.test(c1);
      if (visibleSet && !keepHidden && /^[SABCDF]/.test(c0) && c1 && !visibleSet.has(`${c0}|${c1}`)) continue;
      const rk = raw.slice(0, 2).map(tidy).join('|');
      const cells = [];
      raw.forEach((v, c) => {
        const t = v.replace(/\t/g, ' ').trim();
        if (!t) return;
        const cell = { c, t };
        const mr = rk && byRowCol.get(`${rk}::${c}`);
        const mc = byColText.get(`${c}::${tidy(t)}`);
        const l = (mr && mr.l) || (mc && mc.l);
        if (l) cell.l = l;
        if (mr) {
          if (mr.rs > 1) cell.rs = mr.rs;
          if (mr.st) cell.st = mr.st;
          if (mr.cm) cell.cm = mr.cm;
        }
        cells.push(cell);
      });
      out.push(cells);
    }
    return out;
  }

  function fetchVisibleSet(sheetId, gid) {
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
      s.src = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?gid=${gid}&headers=1&tqx=responseHandler:${cbName}`;
      document.head.appendChild(s);
    });
  }

  async function syncTab(tab) {
    const gids = activeTabGids();
    const sid = activeSheetId();
    const syncKey = `${lang}:${tab}`;
    if (synced.has(syncKey) || !gids[tab] || location.protocol === 'file:') return;
    synced.add(syncKey);
    const targetData = curData();
    const reqLang = lang;
    try {
      const [res, vis] = await Promise.all([
        fetch(`https://docs.google.com/spreadsheets/d/${sid}/export?format=csv&gid=${gids[tab]}`, { cache: 'no-store' }),
        (tab === 'keyboards' || tab === 'switches') ? fetchVisibleSet(sid, gids[tab]) : Promise.resolve(null)
      ]);
      if (!res.ok) return;
      const csv = await res.text();
      if (!csv || csv.trim().startsWith('<')) return;
      targetData[tab] = mergeLiveCsv(targetData, tab, csv, vis);
      const now = new Date();
      $('#updated').textContent = `live (${now.toTimeString().slice(0, 5)})`;
      if (currentTab === tab && lang === reqLang && !$('.detail-row', app)) {
        items.length = 0;
        PAGES[tab]();
      }
    } catch (_) { /* offline/blocked fallback to sheets.js */ }
  }

  function route() {
    let tab = location.hash.replace('#', '').split('?')[0];
    if (tab.startsWith('gid=')) tab = GID[tab.slice(4)] || 'menu';
    if (!TABS.includes(tab)) tab = 'menu';
    const prevIdx = TABS.indexOf(currentTab);
    const nextIdx = TABS.indexOf(tab);
    const dirCls = prevIdx === -1 || nextIdx === prevIdx
      ? 'page-enter-right'
      : (nextIdx > prevIdx ? 'page-enter-right' : 'page-enter-left');
    currentTab = tab;
    $$('#tabs a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
    document.body.classList.remove('nav-open');
    closeModal();
    hideTip();
    PAGES[tab]();
    app.classList.remove('page-enter', 'page-enter-right', 'page-enter-left');
    void app.offsetWidth;
    app.classList.add('page-enter', dirCls);
    window.scrollTo({ top: 0 });
    syncTab(tab);
  }

  const themeBtn = $('#theme-btn');
  const themeMenu = $('#theme-menu');
  const SUN_ICO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const MOON_ICO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  const THEME_LIST = [
    { id: 'classic',  ru: 'Классическая', en: 'Classic',  dot: '#0b0b12' },
    { id: 'light',    ru: 'Светлая',      en: 'Light',    dot: '#f4f5f8' },
    { id: 'graphite', ru: 'Графитовая',   en: 'Graphite', dot: '#181b21' },
    { id: 'geodify',  ru: 'Geodify',      en: 'Geodify',  dot: 'linear-gradient(135deg,#2a1f3d,#d4a373)' }
  ];
  const ACCENT_LIST = [
    { id: 'purple', c1: '#a78bfa', c2: '#c4b5fd', rgb: '167, 139, 250', ru: 'Фиолетовый', en: 'Purple' },
    { id: 'blue',   c1: '#38bdf8', c2: '#7dd3fc', rgb: '56, 189, 248',  ru: 'Голубой',    en: 'Blue' },
    { id: 'teal',   c1: '#2dd4bf', c2: '#5eead4', rgb: '45, 212, 191',  ru: 'Бирюзовый',  en: 'Teal' },
    { id: 'green',  c1: '#4ade80', c2: '#86efac', rgb: '74, 222, 128',  ru: 'Зелёный',    en: 'Green' },
    { id: 'orange', c1: '#fb923c', c2: '#fdba74', rgb: '251, 146, 60',  ru: 'Оранжевый',  en: 'Orange' },
    { id: 'pink',   c1: '#f472b6', c2: '#f9a8d4', rgb: '244, 114, 182', ru: 'Розовый',    en: 'Pink' },
    { id: 'yellow', c1: '#facc15', c2: '#fde047', rgb: '250, 204, 21',  ru: 'Жёлтый',     en: 'Yellow' }
  ];
  const curTheme = () => document.documentElement.dataset.theme || 'classic';
  const curAccent = () => {
    try { return localStorage.getItem('gd_accent') || 'purple'; } catch (e) { return 'purple'; }
  };
  const isRgbOn = () => document.documentElement.dataset.rgb !== 'off';
  function applyAccent(id) {
    const a = ACCENT_LIST.find(x => x.id === id) || ACCENT_LIST[0];
    const root = document.documentElement.style;
    root.setProperty('--accent', a.c1);
    root.setProperty('--accent2', a.c2);
    root.setProperty('--accent-rgb', a.rgb);
    try { localStorage.setItem('gd_accent', a.id); } catch (err) {}
  }
  function renderThemeMenu() {
    const active = curTheme();
    const activeAcc = curAccent();
    const rgbOn = isRgbOn();
    const themesHtml = THEME_LIST.map(t =>
      `<button class="theme-opt${t.id === active ? ' on' : ''}" data-set-theme="${t.id}"><span>${isEn() ? t.en : t.ru}</span><i class="theme-dot" style="background:${t.dot}"></i></button>`
    ).join('');
    const accentsHtml = ACCENT_LIST.map(a =>
      `<button class="accent-swatch${a.id === activeAcc ? ' on' : ''}" data-set-accent="${a.id}" title="${isEn() ? a.en : a.ru}" aria-label="${isEn() ? a.en : a.ru}" style="background:${a.c1}">${a.id === activeAcc ? '✓' : ''}</button>`
    ).join('');
    const rgbHtml = `<button class="theme-opt${rgbOn ? ' on' : ''}" data-toggle-rgb="1"><span>${isEn() ? 'Background glow' : 'Свечение фона'}</span><span>${rgbOn ? (isEn() ? 'ON' : 'ВКЛ') : (isEn() ? 'OFF' : 'ВЫКЛ')}</span></button>`;
    themeMenu.innerHTML = `${themesHtml}<div class="theme-sep"></div><div class="theme-label">${isEn() ? 'Accent color' : 'Цвет оформления'}</div><div class="accent-grid">${accentsHtml}</div><div class="theme-sep"></div>${rgbHtml}`;
    const isLight = active === 'light';
    themeBtn.innerHTML = isLight ? SUN_ICO : MOON_ICO;
    themeBtn.title = isEn() ? 'Theme & Color' : 'Тема и цвет';
    themeBtn.setAttribute('aria-label', themeBtn.title);
  }
  renderThemeMenu();
  themeBtn.addEventListener('click', e => {
    e.stopPropagation();
    themeMenu.hidden = !themeMenu.hidden;
  });
  themeMenu.addEventListener('click', e => {
    const acc = e.target.closest('[data-set-accent]');
    if (acc) {
      applyAccent(acc.dataset.setAccent);
      renderThemeMenu();
      return;
    }
    const rgb = e.target.closest('[data-toggle-rgb]');
    if (rgb) {
      const nextOn = !isRgbOn();
      if (nextOn) delete document.documentElement.dataset.rgb;
      else document.documentElement.dataset.rgb = 'off';
      try { localStorage.setItem('gd_rgb', nextOn ? 'on' : 'off'); } catch (err) {}
      renderThemeMenu();
      return;
    }
    const b = e.target.closest('[data-set-theme]');
    if (!b) return;
    const t = b.dataset.setTheme;
    if (t === 'classic') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
    try { localStorage.setItem('gd_theme', t); } catch (err) {}
    themeMenu.hidden = true;
    renderThemeMenu();
  });
  document.addEventListener('click', e => {
    if (!themeMenu.hidden && !e.target.closest('.theme-wrap')) themeMenu.hidden = true;
  });

  const RU_TABS = { menu: 'Главная', keyboards: 'Клавиатуры', switches: 'Свитчи', monitors: 'Мониторы', mouse: 'Мыши', os: 'CustomOS' };
  const langBtn = $('#lang-btn');
  function applyChromeI18n() {
    document.documentElement.lang = lang;
    langBtn.textContent = lang.toUpperCase();
    $$('#tabs a').forEach(a => {
      const k = a.dataset.tab;
      a.textContent = isEn() ? EN.ui.tabs[k] : RU_TABS[k];
    });
    if ($('#f-src')) $('#f-src').textContent = isEn() ? EN.ui.footerSource : 'Данные:';
    if ($('#f-upd')) $('#f-upd').textContent = isEn() ? EN.ui.footerUpdated : 'обновлено';
    if ($('#f-disc')) $('#f-disc').textContent = isEn() ? EN.ui.footerDisclaimer : 'Тирлист актуален для игры в Geometry Dash — для других игр он может отличаться.';
  }
  applyChromeI18n();
  langBtn.addEventListener('click', () => {
    lang = isEn() ? 'ru' : 'en';
    try { localStorage.setItem('gd_lang', lang); } catch (e) {}
    applyChromeI18n();
    renderThemeMenu();
    items.length = 0;
    route();
  });

  let doviClicks = 0;
  let eeOpenedAt = 0;
  function openEasterEgg() {
    eeOpenedAt = Date.now();
    $('#modal-body').innerHTML = `
      <div class="ee-box">
        <div class="detail-head"><strong>🔒 ${isEn() ? 'Secret Menu' : 'Секретное меню'}</strong></div>
        <p class="muted">${isEn() ? 'Hint: Music' : 'Подсказка: Музыка'}</p>
        <form class="ee-form" id="ee-form">
          <input class="ee-input" id="ee-input" type="text" autocomplete="off" placeholder="${isEn() ? 'Enter secret word...' : 'Впиши слово...'}">
          <button class="btn" type="submit">${isEn() ? 'Check' : 'Проверить'}</button>
        </form>
        <div class="ee-msg" id="ee-msg"></div>
      </div>`;
    $('#modal').hidden = false;
    document.body.classList.add('no-scroll');
    const inp = $('#ee-input');
    if (inp) inp.focus();
    const form = $('#ee-form');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const val = (inp ? inp.value : '').trim().toLowerCase();
      const msg = $('#ee-msg');
      if (!msg) return;
      if (val === 'maretu') {
        msg.innerHTML = '<div class="ee-win">Ты нашёл пасхалку, пиши мне в тг <a href="https://t.me/aquaprih" target="_blank" rel="noreferrer">@aquaprih</a></div>';
      } else {
        msg.innerHTML = `<div class="muted small">${isEn() ? 'Nope, try again...' : 'Неверно, попробуй ещё...'}</div>`;
      }
    });
  }

  $('#burger').addEventListener('click', () => document.body.classList.toggle('nav-open'));
  app.addEventListener('click', e => {
    if (e.target.closest('[data-easter="itzdovi"]')) {
      doviClicks++;
      if (doviClicks >= 10) {
        doviClicks = 0;
        openEasterEgg();
      }
    } else if (currentTab === 'menu') {
      doviClicks = 0;
    }
  });
  $('#updated').textContent = window.SHEET_UPDATED || '—';
  window.addEventListener('hashchange', route);
  route();
})();
