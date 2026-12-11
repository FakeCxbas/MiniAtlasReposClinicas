#!/usr/bin/env python3
"""Read/write-cached JSON API and static frontend server with automatic ES translation."""
import json
import mimetypes
import os
import re
import sqlite3
import threading
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'data/clinica.db'
DIST = ROOT / 'frontend/dist'

_DB_LOCK = threading.Lock()
_MEM_CACHE = {}


def connect(write=False):
    if write:
        conn = sqlite3.connect(str(DB), timeout=30)
        conn.execute('PRAGMA busy_timeout=15000')
        return conn
    conn = sqlite3.connect(f'file:{DB}?mode=ro', uri=True, timeout=15)
    conn.execute('PRAGMA busy_timeout=10000')
    return conn


def dicts(cur):
    names = [x[0] for x in cur.description]
    return [dict(zip(names, r)) for r in cur.fetchall()]


def _gt_request(text, sl='en', tl='es'):
    url = (
        'https://translate.googleapis.com/translate_a/single'
        f'?client=gtx&sl={sl}&tl={tl}&dt=t&q=' + urllib.parse.quote(text)
    )
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=12) as r:
        data = json.loads(r.read().decode('utf-8'))
    return ''.join(seg[0] for seg in (data[0] or []) if seg and seg[0])


def translate_text(text, sl='en', tl='es'):
    if not text or not text.strip():
        return text or ''
    key = (sl, tl, text)
    if key in _MEM_CACHE:
        return _MEM_CACHE[key]

    # Chunk long texts cleanly by paragraph / sentence <= 1400 chars
    if len(text) <= 1400:
        try:
            out = _gt_request(text, sl=sl, tl=tl)
            _MEM_CACHE[key] = out
            return out
        except Exception:
            return text

    parts = []
    buf = ''
    for para in text.split('\n'):
        if len(para) > 1400:
            sentences = re.split(r'(?<=[.!?])\s+', para)
            for s in sentences:
                if len(buf) + len(s) + 1 > 1350 and buf:
                    parts.append(buf)
                    buf = s
                else:
                    buf = (buf + ' ' + s).strip() if buf else s
            if buf:
                parts.append(buf)
                buf = ''
        else:
            if len(buf) + len(para) + 1 > 1350 and buf:
                parts.append(buf)
                buf = para
            else:
                buf = (buf + '\n' + para) if buf else para
    if buf:
        parts.append(buf)

    translated = []
    for p in parts:
        try:
            translated.append(_gt_request(p, sl=sl, tl=tl))
        except Exception:
            translated.append(p)
    out = '\n'.join(translated)
    _MEM_CACHE[key] = out
    return out


def translate_batch_titles(items):
    """Batch translate missing title_es for a list of case dicts and persist to SQLite."""
    missing = [c for c in items if not c.get('title_es') and c.get('title')]
    if not missing:
        return
    # Batch in groups keeping query <= 1400 chars
    batches = []
    cur, cur_len = [], 0
    for c in missing:
        t = c['title'].replace('\n', ' ').strip()
        if cur and cur_len + len(t) + 1 > 1350:
            batches.append(cur)
            cur, cur_len = [], 0
        cur.append((c, t))
        cur_len += len(t) + 1
    if cur:
        batches.append(cur)

    updates = []
    for batch in batches:
        joined = '\n'.join(t for _, t in batch)
        try:
            tr = _gt_request(joined, sl='en', tl='es')
            lines = tr.split('\n')
            if len(lines) == len(batch):
                for (c, _), line in zip(batch, lines):
                    c['title_es'] = line.strip()
                    updates.append((c['title_es'], c['id']))
                continue
        except Exception:
            pass
        for c, t in batch:
            c['title_es'] = translate_text(t, sl='en', tl='es')
            updates.append((c['title_es'], c['id']))

    if updates:
        try:
            with _DB_LOCK:
                wconn = connect(write=True)
                wconn.executemany('UPDATE cases SET title_es=? WHERE id=?', updates)
                wconn.commit()
                wconn.close()
        except Exception:
            pass


def ensure_case_translated(row):
    """Ensure a single case has both title_es and summary_es persisted in SQLite."""
    changed = False
    if not row.get('title_es') and row.get('title'):
        row['title_es'] = translate_text(row['title'], sl='en', tl='es')
        changed = True
    if not row.get('summary_es') and row.get('summary'):
        row['summary_es'] = translate_text(row['summary'], sl='en', tl='es')
        changed = True
    if changed:
        try:
            with _DB_LOCK:
                wconn = connect(write=True)
                wconn.execute(
                    'UPDATE cases SET title_es=?, summary_es=? WHERE id=?',
                    (row.get('title_es'), row.get('summary_es'), row['id']),
                )
                wconn.commit()
                wconn.close()
        except Exception:
            pass
    return row


def clean_medical_term(term, kind=''):
    """Clean clinical labels (SNOMED tags, dosages, ICD codes) for accurate encyclopedia lookup."""
    t = (term or '').strip()
    # Strip leading ICD-10 code like 'K802 ' or 'J189 '
    t = re.sub(r'^[A-Z]\d{2,4}[A-Z0-9]?\s+', '', t)
    # Strip trailing SNOMED qualifiers like '(trastorno)', '(hallazgo)', '(procedimiento)'
    t = re.sub(r'\s*\((?:trastorno|hallazgo|procedimiento|situación|régimen/terapia|sustancia|producto|estructura corporal)\)\s*$', '', t, flags=re.IGNORECASE)
    # For medications, strip dosage/formulation suffixes (e.g. '500 mg comprimido oral', '10 MG/ML')
    if kind == 'medicamento':
        t = re.sub(r'\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ml|l|meq|ui|iu|%|h|hr|horas)\b.*$', '', t, flags=re.IGNORECASE)
        t = re.sub(r'\b(?:tableta|comprimido|cápsula|solución|inyección|oral|inyectable|suspensión|jarabe|crema|ungüento|aerosol|parche|gotas|polvo|vial|jeringa)\b.*$', '', t, flags=re.IGNORECASE)
    # Strip trailing punctuation and extra spaces
    t = re.sub(r'[,;:/-]+$', '', t).strip()
    t = re.sub(r'\s+', ' ', t)
    return t or (term or '').strip()


def fetch_wiki_es(query):
    """Search Spanish Wikipedia and return title, summary, fuller extract, and URL."""
    try:
        u = (
            'https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch='
            + urllib.parse.quote(query)
            + '&srlimit=3&format=json'
        )
        req = urllib.request.Request(u, headers={'User-Agent': 'AtlasHistorialesClinicos/1.0'})
        with urllib.request.urlopen(req, timeout=8) as r:
            search_data = json.loads(r.read().decode('utf-8'))
        hits = search_data.get('query', {}).get('search', [])
        if not hits:
            return None
        title = hits[0]['title']
        u2 = (
            'https://es.wikipedia.org/w/api.php?action=query&prop=extracts|info&inprop=url'
            '&exchars=2200&explaintext=1&redirects=1&format=json&titles='
            + urllib.parse.quote(title)
        )
        req2 = urllib.request.Request(u2, headers={'User-Agent': 'AtlasHistorialesClinicos/1.0'})
        with urllib.request.urlopen(req2, timeout=8) as r:
            page_data = json.loads(r.read().decode('utf-8'))
        pages = page_data.get('query', {}).get('pages', {})
        for page in pages.values():
            extract = (page.get('extract') or '').strip()
            if extract:
                return {
                    'title': page.get('title') or title,
                    'extract': extract,
                    'url': page.get('fullurl') or f"https://es.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}",
                    'source': 'Wikipedia en español',
                }
    except Exception:
        pass
    return None


def fetch_medlineplus_es(query):
    """Search NIH MedlinePlus Spanish health topics."""
    try:
        u = 'https://wsearch.nlm.nih.gov/ws/query?db=healthTopicsSpanish&term=' + urllib.parse.quote(query) + '&retmax=1'
        req = urllib.request.Request(u, headers={'User-Agent': 'AtlasHistorialesClinicos/1.0'})
        with urllib.request.urlopen(req, timeout=8) as r:
            xml = ET.fromstring(r.read())
        doc = xml.find('.//document')
        if doc is None:
            return None
        url = doc.get('url') or ''
        title_el = doc.find("content[@name='title']")
        sum_el = doc.find("content[@name='FullSummary']")
        title = re.sub(r'<[^>]+>', '', ''.join(title_el.itertext()) if title_el is not None else '').strip()
        summary = re.sub(r'<[^>]+>', '', ''.join(sum_el.itertext()) if sum_el is not None else '').strip()
        if summary:
            return {
                'title': title or query,
                'summary': summary[:1800],
                'url': url,
                'source': 'MedlinePlus (NIH)',
            }
    except Exception:
        pass
    return None


def explain_medical_term(raw_term, kind=''):
    """Return cached or freshly fetched Spanish explanation + INEC stats + related PubMed cases."""
    clean = clean_medical_term(raw_term, kind=kind)
    cache_key = f'{kind}::{clean.lower()}'

    try:
        c = connect()
        row = c.execute('SELECT payload_json FROM medical_glossary_cache WHERE term_key=?', (cache_key,)).fetchone()
        c.close()
        if row:
            return json.loads(row[0])
    except Exception:
        pass

    wiki = fetch_wiki_es(clean)
    if not wiki and len(clean.split()) > 3:
        wiki = fetch_wiki_es(' '.join(clean.split()[:3]))
    medline = fetch_medlineplus_es(clean)

    # Check INEC 2024 stats matching this term (for diagnoses/consultations)
    inec_match = None
    related_cases = []
    try:
        c = connect()
        if kind in ('diagnostico', 'consulta', 'inec', '') and len(clean) >= 4:
            words = [w for w in re.findall(r'[\w]+', clean, flags=re.UNICODE) if len(w) >= 4][:2]
            if words:
                like_clause = ' AND '.join('lower(cie10) LIKE ?' for _ in words)
                like_args = [f'%{w.lower()}%' for w in words]
                tot, days, dead = c.execute(
                    f'SELECT coalesce(sum(egresos),0), coalesce(sum(suma_dias),0), coalesce(sum(fallecidos),0) FROM inec_agg WHERE {like_clause}',
                    like_args,
                ).fetchone()
                if tot and tot > 0:
                    inec_match = {
                        'egresos': tot,
                        'promedio_estancia': round(days / tot, 1),
                        'fallecidos': dead,
                        'tasa_mortalidad_pct': round(100.0 * dead / tot, 2),
                    }

        # Find 3 related real cases from cases_fts
        en_term = translate_text(clean, sl='es', tl='en')
        tokens = re.findall(r'[\w]+', en_term, flags=re.UNICODE)[:4]
        if tokens:
            match = ' AND '.join('"' + t.replace('"', '""') + '"' for t in tokens)
            rows = dicts(
                c.execute(
                    'SELECT c.id, c.source, c.pmid, c.title, c.title_es, c.pub_date, c.age, c.gender '
                    'FROM cases c JOIN cases_fts f ON f.rowid=c.id WHERE cases_fts MATCH ? '
                    'ORDER BY CASE c.source WHEN \'pubmed_2025_2026\' THEN 0 ELSE 1 END, c.pub_date DESC LIMIT 3',
                    [match],
                )
            )
            c.close()
            if rows:
                translate_batch_titles(rows)
                related_cases = rows
        else:
            c.close()
    except Exception:
        try:
            c.close()
        except Exception:
            pass

    payload = {
        'raw_term': raw_term,
        'clean_term': clean,
        'kind': kind,
        'wiki': wiki,
        'medline': medline,
        'inec': inec_match,
        'related_cases': related_cases,
    }

    try:
        with _DB_LOCK:
            wconn = connect(write=True)
            wconn.execute(
                'CREATE TABLE IF NOT EXISTS medical_glossary_cache (term_key TEXT PRIMARY KEY, payload_json TEXT NOT NULL)'
            )
            wconn.execute(
                'INSERT OR REPLACE INTO medical_glossary_cache VALUES(?, ?)',
                (cache_key, json.dumps(payload, ensure_ascii=False)),
            )
            wconn.commit()
            wconn.close()
    except Exception:
        pass

    return payload


class Handler(BaseHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def send(self, obj, status=200):
        data = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        u = urlparse(self.path)
        path = unquote(u.path)
        q = parse_qs(u.query)
        c = connect()
        try:
            if path == '/api/overview':
                n = lambda sql: c.execute(sql).fetchone()[0]
                return self.send(
                    dict(
                        patients_total=n('select count(*) from patients'),
                        patients_mimic=n("select count(*) from patients where source='mimic'"),
                        patients_synthea=n("select count(*) from patients where source='synthea'"),
                        cases_total=n('select count(*) from cases'),
                        cases_pubmed_recent=n("select count(*) from cases where source='pubmed_2025_2026'"),
                        cases_pmc=n("select count(*) from cases where source='pmc_patients'"),
                        inec_total_egresos=n('select coalesce(sum(egresos),0) from inec_agg'),
                    )
                )

            if path == '/api/patients':
                where, args = [], []
                if q.get('source'):
                    where.append('source=?')
                    args.append(q['source'][0])
                if q.get('q'):
                    where.append('search_text LIKE ?')
                    args.append('%' + q['q'][0] + '%')
                cond = ' WHERE ' + ' AND '.join(where) if where else ''
                total = c.execute('select count(*) from patients' + cond, args).fetchone()[0]
                limit = max(1, min(500, int(q.get('limit', ['60'])[0])))
                off = max(0, int(q.get('offset', ['0'])[0]))
                items = dicts(
                    c.execute(
                        'select * from patients' + cond + ' order by encounters_count desc limit ? offset ?',
                        args + [limit, off],
                    )
                )
                return self.send({'total': total, 'items': items})

            m = re.fullmatch(r'/api/patients/(.+)', path)
            if m:
                pid = m.group(1)
                cur = c.execute('select * from patients where id=?', (pid,))
                p = cur.fetchone()
                if not p:
                    return self.send({'error': 'Not found'}, 404)
                result = {'patient': dict(zip([x[0] for x in cur.description], p))}
                for t, order in (
                    ('encounters', 'start_date DESC'),
                    ('diagnoses', 'seq_num ASC, start_date DESC'),
                    ('medications', 'start_date DESC'),
                    ('procedures', 'proc_date DESC'),
                    ('labs', 'chart_date DESC'),
                ):
                    result[t] = dicts(c.execute(f'select * from {t} where patient_id=? order by {order}', (pid,)))
                return self.send(result)

            m = re.fullmatch(r'/api/encounters/(.+)', path)
            if m:
                eid = m.group(1)
                cur = c.execute('select * from encounters where id=?', (eid,))
                enc = cur.fetchone()
                if not enc:
                    return self.send({'error': 'Not found'}, 404)
                result = {'encounter': dict(zip([x[0] for x in cur.description], enc))}
                for t, order in (
                    ('diagnoses', 'seq_num ASC, start_date DESC'),
                    ('medications', 'start_date DESC'),
                    ('procedures', 'proc_date DESC'),
                    ('labs', 'chart_date DESC'),
                ):
                    result[t] = dicts(c.execute(f'select * from {t} where encounter_id=? order by {order}', (eid,)))
                return self.send(result)

            if path == '/api/explain':
                term = q.get('term', [''])[0].strip()
                kind = q.get('kind', [''])[0].strip()
                c.close()
                if not term:
                    return self.send({'error': 'Missing term'}, 400)
                return self.send(explain_medical_term(term, kind=kind))

            if path == '/api/cases':
                term = q.get('q', [''])[0].strip()
                source = q.get('source', [''])[0].strip()
                limit = max(1, min(100, int(q.get('limit', ['25'])[0])))
                off = max(0, int(q.get('offset', ['0'])[0]))

                if term:
                    # Translate Spanish search query to English for FTS5 across all 250k PubMed/PMC cases
                    en_term = translate_text(term, sl='es', tl='en')
                    tokens = re.findall(r'[\w]+', en_term, flags=re.UNICODE)
                    match = ' AND '.join('"' + t.replace('"', '""') + '"' for t in tokens) or '""'
                    base = ' FROM cases c JOIN cases_fts f ON f.rowid=c.id WHERE cases_fts MATCH ?'
                    args = [match]
                    if source:
                        base += ' AND c.source=?'
                        args.append(source)
                    total = c.execute('select count(*)' + base, args).fetchone()[0]
                    # Fallback to raw term if translated query had 0 hits
                    if total == 0 and en_term.lower() != term.lower():
                        tokens = re.findall(r'[\w]+', term, flags=re.UNICODE)
                        match = ' AND '.join('"' + t.replace('"', '""') + '"' for t in tokens) or '""'
                        args = [match] + ([source] if source else [])
                        total = c.execute('select count(*)' + base, args).fetchone()[0]
                    order = ' ORDER BY CASE c.source WHEN \'pubmed_2025_2026\' THEN 0 ELSE 1 END, c.pub_date DESC, c.id DESC'
                    items = dicts(c.execute('select c.*' + base + order + ' limit ? offset ?', args + [limit, off]))
                else:
                    filters, args = [], []
                    if source:
                        filters.append('c.source=?')
                        args.append(source)
                    base = ' FROM cases c' + ((' WHERE ' + ' AND '.join(filters)) if filters else '')
                    total = c.execute('select count(*)' + base, args).fetchone()[0]
                    order = " ORDER BY CASE c.source WHEN 'pubmed_2025_2026' THEN 0 ELSE 1 END, c.pub_date DESC, c.id DESC"
                    items = dicts(c.execute('select c.*' + base + order + ' limit ? offset ?', args + [limit, off]))

                c.close()
                translate_batch_titles(items)
                # Return clean Spanish-first items (don't send raw English summary in list if untranslated)
                for it in items:
                    if not it.get('summary_es'):
                        it['summary'] = ''
                return self.send({'total': total, 'items': items})

            m = re.fullmatch(r'/api/cases/(\d+)', path)
            if m:
                cur = c.execute('select * from cases where id=?', (m.group(1),))
                row = cur.fetchone()
                if not row:
                    return self.send({'error': 'Not found'}, 404)
                item = dict(zip([d[0] for d in cur.description], row))
                c.close()
                item = ensure_case_translated(item)
                return self.send(item)

            if path == '/api/inec/filters':
                return self.send(
                    {
                        key: [
                            r[0]
                            for r in c.execute(
                                f'select distinct {col} from inec_agg where {col} is not null order by {col}'
                            )
                        ]
                        for key, col in [
                            ('provincias', 'provincia'),
                            ('sexos', 'sexo'),
                            ('grupos_edad', 'grupo_edad'),
                            ('sectores', 'sector'),
                        ]
                    }
                )

            if path == '/api/inec/stats':
                cols = ['provincia', 'sexo', 'grupo_edad', 'sector']
                clauses, args = [], []
                for col in cols:
                    v = q.get(col, [''])[0]
                    if v:
                        clauses.append(col + '=?')
                        args.append(v)
                w = (' WHERE ' + ' AND '.join(clauses)) if clauses else ''
                total, days, dead = c.execute(
                    'select coalesce(sum(egresos),0),coalesce(sum(suma_dias),0),coalesce(sum(fallecidos),0) from inec_agg'
                    + w,
                    args,
                ).fetchone()
                return self.send(
                    {
                        'total_egresos': total,
                        'promedio_estancia': days / total if total else 0,
                        'total_fallecidos': dead,
                        'tasa_mortalidad_pct': 100 * dead / total if total else 0,
                        'top_diagnosticos': dicts(
                            c.execute(
                                'select cie10,sum(egresos) egresos,sum(fallecidos) fallecidos,sum(suma_dias)*1.0/sum(egresos) promedio_estancia from inec_agg'
                                + w
                                + ' group by cie10 order by egresos desc limit 15',
                                args,
                            )
                        ),
                        'top_especialidades': dicts(
                            c.execute(
                                'select especialidad,sum(egresos) egresos from inec_agg'
                                + w
                                + ' group by especialidad order by egresos desc limit 10',
                                args,
                            )
                        ),
                        'por_sexo': dicts(
                            c.execute(
                                'select sexo as label,sum(egresos) egresos from inec_agg'
                                + w
                                + ' group by sexo order by egresos desc',
                                args,
                            )
                        ),
                        'por_sector': dicts(
                            c.execute(
                                'select sector as label,sum(egresos) egresos from inec_agg'
                                + w
                                + ' group by sector order by egresos desc',
                                args,
                            )
                        ),
                    }
                )

            c.close()
        except Exception as e:
            try:
                c.close()
            except Exception:
                pass
            return self.send({'error': str(e)}, 500)
        self.static(path)

    def static(self, path):
        target = (DIST / path.lstrip('/')).resolve() if path != '/' else DIST / 'index.html'
        try:
            target.relative_to(DIST.resolve())
        except ValueError:
            target = DIST / 'index.html'
        if not target.is_file():
            target = DIST / 'index.html'
        if not target.is_file():
            return self.send({'error': 'Not found'}, 404)
        data = target.read_bytes()
        typ = mimetypes.guess_type(target.name)[0] or 'application/octet-stream'
        if target.suffix == '.js':
            typ = 'application/javascript; charset=utf-8'
        elif target.suffix == '.css':
            typ = 'text/css; charset=utf-8'
        elif target.suffix == '.html':
            typ = 'text/html; charset=utf-8'
        self.send_response(200)
        self.send_header('Content-Type', typ)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', int(os.environ.get('PORT', '8000'))), Handler).serve_forever()
