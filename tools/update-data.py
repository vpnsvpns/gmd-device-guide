#!/usr/bin/env python3
"""Скачивает все листы публичной Google-таблицы (включая ссылки и rowspan) и сохраняет в data/sheets.js."""
from html.parser import HTMLParser
from html import unescape
from urllib.parse import unquote, urlparse, parse_qs
from urllib.request import urlopen, Request
from datetime import datetime, timezone, timedelta
import json
import os
import re

SHEET_ID = '1eRew9GtZz_gpvAuEocC12j8iXREsZ4kCTB9Gz69xFm4'
SHEETS = [
    ('menu', '277518691'),
    ('keyboards', '1270436232'),
    ('switches', '1048614127'),
    ('monitors', '1088248121'),
    ('mouse', '273261908'),
    ('os', '42921253'),
]


def clean_url(href: str) -> str:
    href = unescape(href)
    if href.startswith('https://www.google.com/url?'):
        q = parse_qs(urlparse(href).query).get('q')
        if q:
            return q[0]
    return href


class SheetParser(HTMLParser):
    def __init__(self):
        super().__init__()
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


def fetch_sheet(gid: str):
    url = f'https://docs.google.com/spreadsheets/d/{SHEET_ID}/htmlview/sheet?headers=false&gid={gid}'
    req = Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urlopen(req, timeout=30) as resp:
        html = resp.read().decode('utf-8')
    parser = SheetParser()
    parser.feed(html)
    return parser.rows


def main():
    out = {}
    for key, gid in SHEETS:
        print(f'Fetching {key} ({gid})...')
        out[key] = fetch_sheet(gid)

    payload = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    msk = timezone(timedelta(hours=3))
    stamp = datetime.now(msk).strftime('%Y-%m-%d %H:%M')
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    dest = os.path.join(root, 'data', 'sheets.js')

    # Если сами данные не изменились, не перезаписываем файл ради одной лишь метки времени
    if os.path.exists(dest):
        with open(dest, 'r', encoding='utf-8') as f:
            old = f.read()
        m = re.search(r'window\.SHEET_DATA = (.+?);\n', old)
        if m and m.group(1) == payload:
            print('No changes in sheet data.')
            return

    js = (
        '// Сгенерировано tools/update-data.py — не редактировать вручную\n'
        f'window.SHEET_DATA = {payload};\n'
        f"window.SHEET_UPDATED = '{stamp}';\n"
    )
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, 'w', encoding='utf-8') as f:
        f.write(js)
    print(f'Updated {dest} ({len(js) // 1024} KB)')


if __name__ == '__main__':
    main()
