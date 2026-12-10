#!/usr/bin/env python3
"""Скачивает все листы публичной Google-таблицы (включая ссылки и rowspan) и сохраняет в data/sheets.js."""
from html.parser import HTMLParser
from html import unescape
from urllib.parse import unquote, urlparse, parse_qs
from urllib.request import urlopen, Request
from datetime import datetime, timezone, timedelta
import io
import json
import os
import re
import xml.etree.ElementTree as ET
import zipfile

SHEET_ID = '1eRew9GtZz_gpvAuEocC12j8iXREsZ4kCTB9Gz69xFm4'
SHEETS = [
    ('menu', '277518691'),
    ('keyboards', '1270436232'),
    ('switches', '1048614127'),
    ('monitors', '1088248121'),
    ('mouse', '273261908'),
    ('os', '42921253'),
]

SHEET_ID_EN = '1KcFrx61sztRZNOoZAXz96EggUBBGZgjDDww-ZnIx7jw'
SHEETS_EN = [
    ('menu', '1220377562'),
    ('keyboards', '1927623267'),
    ('switches', '1191088382'),
    ('monitors', '759074310'),
    ('mouse', '1330030079'),
    ('os', '712563545'),
]


def clean_url(href: str) -> str:
    href = unescape(href)
    if href.startswith('https://www.google.com/url?'):
        q = parse_qs(urlparse(href).query).get('q')
        if q:
            return q[0]
    return href


class SheetParser(HTMLParser):
    def __init__(self, strike_classes=None):
        super().__init__()
        self.strike_classes = strike_classes or set()
        self.in_tbody = False
        self.in_td = False
        self.in_a = False
        self.rows = []
        self.cur_row = []
        self.occupied = set()
        self.r = 0
        self.c = 0
        self.td_cs = 1
        self.td_rs = 1
        self.td_st = False
        self.td_text = []
        self.td_links = []
        self.a_href = ''
        self.a_text = []

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == 'tbody':
            self.in_tbody = True
        elif self.in_tbody and tag == 'tr':
            self.cur_row = []
            self.c = 0
        elif self.in_tbody and tag == 'td':
            while (self.r, self.c) in self.occupied:
                self.c += 1
            self.in_td = True
            self.td_cs = int(d.get('colspan') or 1)
            self.td_rs = int(d.get('rowspan') or 1)
            self.td_st = any(cls in self.strike_classes for cls in (d.get('class') or '').split())
            for i in range(1, self.td_rs):
                for j in range(self.td_cs):
                    self.occupied.add((self.r + i, self.c + j))
            self.td_text = []
            self.td_links = []
        elif self.in_td and tag == 'br':
            self.td_text.append('\n')
        elif self.in_td and tag == 'a':
            self.in_a = True
            self.a_href = clean_url(d.get('href', ''))
            self.a_text = []

    def handle_endtag(self, tag):
        if tag == 'tbody':
            self.in_tbody = False
        elif self.in_tbody and tag == 'tr':
            self.rows.append(self.cur_row)
            self.r += 1
        elif self.in_td and tag == 'td':
            text = ''.join(self.td_text).replace('\t', ' ').strip()
            if text or self.td_links:
                cell = {'c': self.c, 't': text}
                if self.td_rs > 1:
                    cell['rs'] = self.td_rs
                if self.td_st:
                    cell['st'] = 1
                if self.td_links:
                    cell['l'] = self.td_links
                self.cur_row.append(cell)
            self.c += self.td_cs
            self.in_td = False
        elif self.in_a and tag == 'a':
            lt = ''.join(self.a_text).replace('\t', ' ').strip()
            if self.a_href:
                self.td_links.append([lt, self.a_href])
            self.in_a = False

    def handle_data(self, data):
        if self.in_td:
            self.td_text.append(data)
            if self.in_a:
                self.a_text.append(data)


def fetch_sheet(sheet_id: str, gid: str):
    url = f'https://docs.google.com/spreadsheets/d/{sheet_id}/htmlview/sheet?headers=false&gid={gid}'
    req = Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urlopen(req, timeout=30) as resp:
        html = resp.read().decode('utf-8')
    strike_classes = set(re.findall(r'\.(s\d+)\{[^}]*line-through[^}]*\}', html))
    parser = SheetParser(strike_classes)
    parser.feed(html)
    return parser.rows


def col_to_idx(col: str) -> int:
    n = 0
    for ch in col:
        n = n * 26 + (ord(ch.upper()) - 64)
    return n - 1


def fetch_comments(sheet_id: str, tab_names: dict) -> dict:
    """Downloads XLSX export once and extracts {tab_key: {'by_key': {(r0, r1, col): txt}, 'by_cell': {(col, cell_txt): txt}}}."""
    url = f'https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=xlsx'
    req = Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    try:
        with urlopen(req, timeout=40) as resp:
            raw = resp.read()
    except Exception as e:
        print(f'Warning: XLSX comments fetch failed for {sheet_id}: {e}')
        return {}
    ns = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
    out = {}
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        sst = []
        if 'xl/sharedStrings.xml' in zf.namelist():
            sxml = ET.fromstring(zf.read('xl/sharedStrings.xml'))
            for si in sxml.findall(f'{ns}si'):
                sst.append(''.join(t.text or '' for t in si.findall(f'.//{ns}t')))
        wb = ET.fromstring(zf.read('xl/workbook.xml'))
        rels = ET.fromstring(zf.read('xl/_rels/workbook.xml.rels'))
        rel_map = {r.attrib['Id']: r.attrib['Target'] for r in rels}
        for sh in wb.findall(f'.//{ns}sheet'):
            name = sh.attrib.get('name', '').strip()
            key = tab_names.get(name)
            if not key:
                continue
            rid = sh.attrib.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id', '')
            target = rel_map.get(rid, '').lstrip('/')
            if not target:
                continue
            sh_path = target if target.startswith('xl/') else f'xl/{target}'
            s_rels_path = f"xl/worksheets/_rels/{os.path.basename(target)}.rels"
            if s_rels_path not in zf.namelist() or sh_path not in zf.namelist():
                continue
            s_rels = ET.fromstring(zf.read(s_rels_path))
            comm_path = ''
            for r in s_rels:
                if r.attrib.get('Type', '').endswith('/comments'):
                    t = r.attrib['Target'].lstrip('/')
                    comm_path = t if t.startswith('xl/') else os.path.normpath(os.path.join('xl/worksheets', t)).replace('\\', '/')
                    break
            if not comm_path or comm_path not in zf.namelist():
                continue
            # Parse sheet cell values by (row_num_1based, col_0based)
            sh_xml = ET.fromstring(zf.read(sh_path))
            row_vals = {}
            for rw in sh_xml.findall(f'.//{ns}row'):
                rn = int(rw.attrib.get('r', 0))
                rm = {}
                for c_el in rw.findall(f'{ns}c'):
                    ref = c_el.attrib.get('r', '')
                    m = re.match(r'^([A-Z]+)\d+$', ref)
                    if not m:
                        continue
                    ci = col_to_idx(m.group(1))
                    v_el = c_el.find(f'{ns}v')
                    if v_el is None or v_el.text is None:
                        continue
                    val = sst[int(v_el.text)] if c_el.attrib.get('t') == 's' else v_el.text
                    rm[ci] = re.sub(r'\s+', ' ', val).strip()
                if rm:
                    row_vals[rn] = rm

            cxml = ET.fromstring(zf.read(comm_path))
            by_key, by_cell = {}, {}
            for cm in cxml.findall(f'.//{ns}comment'):
                ref = cm.attrib.get('ref', '')
                m = re.match(r'^([A-Z]+)(\d+)$', ref)
                if not m:
                    continue
                col = col_to_idx(m.group(1))
                rn = int(m.group(2))
                txt = ''.join(t.text or '' for t in cm.findall(f'.//{ns}t')).strip()
                if not txt:
                    continue
                rm = row_vals.get(rn, {})
                k0 = rm.get(0, '')
                k1 = rm.get(1, '')
                if k0 or k1:
                    by_key[(k0, k1, col)] = txt
                elif col in rm:
                    by_cell[(col, rm[col])] = txt
            if by_key or by_cell:
                out[key] = {'by_key': by_key, 'by_cell': by_cell}
    return out


def write_bundle(root: str, filename: str, var_name: str, sheet_id: str, sheets: list, tab_names: dict, stamp: str, with_updated: bool):
    comments_by_tab = fetch_comments(sheet_id, tab_names)
    out = {}
    for key, gid in sheets:
        print(f'Fetching {filename}:{key} ({gid})...')
        rows = fetch_sheet(sheet_id, gid)
        cdata = comments_by_tab.get(key)
        if cdata:
            by_key, by_cell = cdata['by_key'], cdata['by_cell']
            for row in rows:
                rm = {c['c']: re.sub(r'\s+', ' ', c['t']).strip() for c in row}
                k0, k1 = rm.get(0, ''), rm.get(1, '')
                for cell in row:
                    cm = by_key.get((k0, k1, cell['c'])) or by_cell.get((cell['c'], rm.get(cell['c'], '')))
                    if cm:
                        cell['cm'] = cm
        out[key] = rows

    payload = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    dest = os.path.join(root, 'data', filename)

    if os.path.exists(dest):
        with open(dest, 'r', encoding='utf-8') as f:
            old = f.read()
        m = re.search(rf'window\.{re.escape(var_name)} = (.+?);\n', old)
        if m and m.group(1) == payload:
            print(f'No changes in {filename}.')
            return

    js = (
        '// Сгенерировано tools/update-data.py — не редактировать вручную\n'
        f'window.{var_name} = {payload};\n'
    )
    if with_updated:
        js += f"window.SHEET_UPDATED = '{stamp}';\n"
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, 'w', encoding='utf-8') as f:
        f.write(js)
    print(f'Updated {dest} ({len(js) // 1024} KB)')


def main():
    msk = timezone(timedelta(hours=3))
    stamp = datetime.now(msk).strftime('%Y-%m-%d %H:%M')
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ru_names = {'Быстрое меню': 'menu', 'Performance Keyboard Tierlist': 'keyboards', 'Magnetic switches': 'switches', 'Monitors': 'monitors', 'Mouse': 'mouse', 'CustomOS': 'os'}
    en_names = {'Quick Menu': 'menu', 'Performance Keyboard Tierlist': 'keyboards', 'Magnetic switches': 'switches', 'Monitors': 'monitors', 'Mouse': 'mouse', 'CustomOS': 'os'}
    write_bundle(root, 'sheets.js', 'SHEET_DATA', SHEET_ID, SHEETS, ru_names, stamp, True)
    write_bundle(root, 'sheets-en.js', 'SHEET_DATA_EN', SHEET_ID_EN, SHEETS_EN, en_names, stamp, False)


if __name__ == '__main__':
    main()
