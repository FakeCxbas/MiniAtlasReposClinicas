#!/usr/bin/env python3
"""Translate all clinical content in data/clinica.db to Spanish (keeping patient names untouched)."""
import concurrent.futures
import json
import re
import sqlite3
import time
import urllib.parse
import urllib.request

DB = 'data/clinica.db'

MAP = {
    'EW EMER.': 'Urgencias',
    'EU OBSERVATION': 'Observación de urgencias',
    'OBSERVATION ADMIT': 'Ingreso en observación',
    'DIRECT EMER.': 'Urgencia directa',
    'SURGICAL SAME DAY ADMISSION': 'Ingreso quirúrgico ambulatorio',
    'AMBULATORY OBSERVATION': 'Observación ambulatoria',
    'DIRECT OBSERVATION': 'Observación directa',
    'ELECTIVE': 'Electivo / Programado',
    'URGENT': 'Urgente',
    'HOME': 'Alta a domicilio',
    'HOME HEALTH CARE': 'Alta con atención domiciliaria',
    'SKILLED NURSING FACILITY': 'Centro de enfermería especializada',
    'REHAB': 'Rehabilitación',
    'DIED': 'Fallecido',
    'HOSPICE': 'Cuidados paliativos',
    'CHRONIC/LONG TERM ACUTE CARE': 'Cuidados agudos a largo plazo',
    'PSYCH FACILITY': 'Centro psiquiátrico',
    'ACUTE HOSPITAL': 'Hospital de agudos',
    'AGAINST ADVICE': 'Alta voluntaria',
    'ASSISTED LIVING': 'Residencia asistida',
    'EMERGENCY ROOM': 'Sala de urgencias',
    'PHYSICIAN REFERRAL': 'Referencia médica',
    'WALK-IN/SELF REFERRAL': 'Consulta espontánea',
    'TRANSFER FROM HOSPITAL': 'Traslado desde hospital',
    'TRANSFER FROM SKILLED NURSING FACILITY': 'Traslado desde centro de enfermería',
    'CLINIC REFERRAL': 'Referencia de clínica',
    'PROCEDURE SITE': 'Área de procedimientos',
    'ambulatory': 'Consulta ambulatoria',
    'wellness': 'Control preventivo',
    'outpatient': 'Consulta externa',
    'inpatient': 'Hospitalización',
    'emergency': 'Urgencias',
    'urgentcare': 'Atención urgente',
    'snf': 'Centro de enfermería',
    'virtual': 'Teleconsulta',
    'hospice': 'Cuidados paliativos',
    'home': 'Domicilio',
    'PO': 'Oral (PO)',
    'IV': 'Intravenosa (IV)',
    'PO/NG': 'Oral / Sonda NG',
    'SC': 'Subcutánea (SC)',
    'IM': 'Intramuscular (IM)',
    'IH': 'Inhalada (IH)',
    'TD': 'Transdérmica (TD)',
    'PR': 'Rectal (PR)',
    'SL': 'Sublingual (SL)',
    'TP': 'Tópica (TP)',
    'IV DRIP': 'Perfusión IV',
    'IV BOLUS': 'Bolo IV',
    'BOTH EYES': 'Ambos ojos',
    'LEFT EYE': 'Ojo izquierdo',
    'RIGHT EYE': 'Ojo derecho',
    'NU': 'Nasal',
    'NG': 'Sonda nasogástrica (NG)',
    'OU': 'Ambos ojos (OU)',
    'OD': 'Ojo derecho (OD)',
    'OS': 'Ojo izquierdo (OS)',
    'abnormal': 'Alterado',
}


def gt_call(text):
    for attempt in range(4):
        try:
            url = (
                'https://translate.googleapis.com/translate_a/single'
                '?client=gtx&sl=en&tl=es&dt=t&q=' + urllib.parse.quote(text)
            )
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=20) as r:
                d = json.loads(r.read().decode('utf-8'))
            return ''.join(seg[0] for seg in (d[0] or []) if seg and seg[0])
        except Exception:
            if attempt == 3:
                return text
            time.sleep(1.0 * (attempt + 1))
    return text


def translate_batch(batch):
    """Translate a list of short strings in one call; fallback individually if line count mismatches."""
    clean = [s.replace('\n', ' ').strip() for s in batch]
    joined = '\n'.join(clean)
    res = gt_call(joined)
    lines = res.split('\n')
    if len(lines) == len(batch):
        return dict(zip(batch, [l.strip() for l in lines]))
    out = {}
    for s, cl in zip(batch, clean):
        out[s] = gt_call(cl).strip()
    return out


def translate_long(text):
    if not text or not text.strip():
        return ''
    if len(text) <= 1400:
        return gt_call(text)
    chunks, buf = [], ''
    for para in text.split('\n'):
        if len(para) > 1400:
            for sent in re.split(r'(?<=[.!?])\s+', para):
                if len(buf) + len(sent) + 1 > 1350 and buf:
                    chunks.append(buf)
                    buf = sent
                else:
                    buf = (buf + ' ' + sent).strip() if buf else sent
            if buf:
                chunks.append(buf)
                buf = ''
        else:
            if len(buf) + len(para) + 1 > 1350 and buf:
                chunks.append(buf)
                buf = para
            else:
                buf = (buf + '\n' + para) if buf else para
    if buf:
        chunks.append(buf)
    return '\n'.join(gt_call(ch) for ch in chunks)


def main():
    t0 = time.time()
    c = sqlite3.connect(DB)
    c.execute('CREATE TABLE IF NOT EXISTS translation_cache(en_text TEXT PRIMARY KEY, es_text TEXT)')
    cache = dict(c.execute('SELECT en_text, es_text FROM translation_cache'))

    fields = [
        ('diagnoses', 'description'),
        ('medications', 'drug'),
        ('medications', 'reason'),
        ('medications', 'route'),
        ('procedures', 'description'),
        ('procedures', 'reason'),
        ('labs', 'name'),
        ('labs', 'flag'),
        ('encounters', 'encounter_type'),
        ('encounters', 'reason'),
        ('encounters', 'outcome'),
        ('encounters', 'location'),
    ]

    # Collect all unique strings across Tab 1
    unique_terms = set()
    for table, col in fields:
        for (v,) in c.execute(f'SELECT DISTINCT {col} FROM {table} WHERE {col} IS NOT NULL'):
            if v and v.strip() and v not in MAP and v not in cache:
                # Skip pure UUIDs (Synthea organization IDs)
                if re.fullmatch(r'[0-9a-fA-F-]{32,36}', v.strip()):
                    continue
                unique_terms.add(v)

    todo = sorted(unique_terms)
    print(f'Tab 1 unique strings to translate: {len(todo)}', flush=True)

    # Pack into batches <= 1400 chars & <= 25 items
    batches, cur, cur_len = [], [], 0
    for s in todo:
        sl = len(s) + 1
        if cur and (cur_len + sl > 1350 or len(cur) >= 25):
            batches.append(cur)
            cur, cur_len = [], 0
        cur.append(s)
        cur_len += sl
    if cur:
        batches.append(cur)

    print(f'Running {len(batches)} translation batches...', flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        for res in ex.map(translate_batch, batches):
            cache.update(res)
            c.executemany('INSERT OR REPLACE INTO translation_cache VALUES(?,?)', list(res.items()))
    c.commit()
    print(f'Tab 1 terms translated in {time.time()-t0:.1f}s', flush=True)

    # Apply updates to Tab 1 tables (NEVER touching patients.display_name)
    for table, col in fields:
        vals = [x[0] for x in c.execute(f'SELECT DISTINCT {col} FROM {table} WHERE {col} IS NOT NULL')]
        updates = []
        for old in vals:
            new = MAP.get(old, cache.get(old, old))
            if new and new != old:
                updates.append((new, old))
        if updates:
            c.executemany(f'UPDATE {table} SET {col}=? WHERE {col}=?', updates)
    c.commit()

    # Rebuild primary_diagnosis and search_text in Spanish (display_name untouched!)
    c.execute(
        '''UPDATE patients
           SET primary_diagnosis = (SELECT description FROM diagnoses d WHERE d.patient_id=patients.id ORDER BY seq_num ASC LIMIT 1),
               search_text = coalesce(display_name,'') || ' ' ||
                             coalesce((SELECT group_concat(distinct description) FROM diagnoses d WHERE d.patient_id=patients.id),'') || ' ' ||
                             coalesce((SELECT group_concat(distinct drug) FROM medications m WHERE m.patient_id=patients.id),'')'''
    )
    c.commit()
    print('Updated Tab 1 tables & Spanish search_text.', flush=True)

    # Ensure cases columns exist + normalize gender
    cols = {r[1] for r in c.execute('PRAGMA table_info(cases)')}
    for col in ('title_es', 'summary_es'):
        if col not in cols:
            c.execute(f'ALTER TABLE cases ADD COLUMN {col} TEXT')
    c.execute("UPDATE cases SET gender = CASE gender WHEN 'M' THEN 'Hombre' WHEN 'F' THEN 'Mujer' ELSE gender END")
    c.commit()

    # Pre-translate all 200 PubMed 2025-2026 cases concurrently
    rows = c.execute(
        "SELECT id, title, summary FROM cases WHERE source='pubmed_2025_2026' AND (title_es IS NULL OR summary_es IS NULL)"
    ).fetchall()
    print(f'Pre-translating {len(rows)} PubMed 2025-2026 cases...', flush=True)

    def tr_case(row):
        cid, title, summary = row
        return cid, translate_long(title or ''), translate_long(summary or '')

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(tr_case, rows))

    c.executemany('UPDATE cases SET title_es=?, summary_es=? WHERE id=?', [(te, se, cid) for cid, te, se in results])
    c.commit()
    c.execute('PRAGMA journal_mode=WAL')
    c.commit()
    print(f'All done in {time.time()-t0:.1f}s!', flush=True)
    c.close()


if __name__ == '__main__':
    main()
