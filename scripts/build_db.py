#!/usr/bin/env python3
"""Build the local clinical research SQLite database using only Python's stdlib."""
import csv, gzip, json, re, sqlite3, xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]; RAW=ROOT/'data/raw'; DB=ROOT/'data/clinica.db'
def rows(path):
    op=gzip.open if str(path).endswith('.gz') else open
    with op(path,'rt',encoding='utf-8-sig',newline='') as f: yield from csv.DictReader(f)
def val(x): return x.strip() if isinstance(x,str) and x.strip() else None
def age(birth,end=None):
    try:
        b=date.fromisoformat(birth[:10]); e=date.fromisoformat((end or '2026-12-31')[:10]); return max(0,e.year-b.year-((e.month,e.day)<(b.month,b.day)))
    except Exception: return None
def clean_name(s): return re.sub(r'\d+$','',s or '').strip()
def build():
    DB.parent.mkdir(parents=True,exist_ok=True)
    if DB.exists(): DB.unlink()
    c=sqlite3.connect(DB); c.execute('PRAGMA journal_mode=OFF'); c.execute('PRAGMA synchronous=OFF')
    c.executescript('''CREATE TABLE patients(id TEXT PRIMARY KEY,source TEXT,display_name TEXT,gender TEXT,age INT,status TEXT,primary_diagnosis TEXT,encounters_count INT DEFAULT 0,diagnoses_count INT DEFAULT 0,medications_count INT DEFAULT 0,labs_count INT DEFAULT 0,search_text TEXT);
    CREATE TABLE encounters(id TEXT,patient_id TEXT,start_date TEXT,end_date TEXT,encounter_type TEXT,reason TEXT,outcome TEXT,location TEXT);
    CREATE TABLE diagnoses(id INTEGER PRIMARY KEY,patient_id TEXT,encounter_id TEXT,code TEXT,code_system TEXT,description TEXT,start_date TEXT,end_date TEXT,seq_num INT);
    CREATE TABLE medications(id INTEGER PRIMARY KEY,patient_id TEXT,encounter_id TEXT,drug TEXT,dose TEXT,route TEXT,reason TEXT,start_date TEXT,end_date TEXT);
    CREATE TABLE procedures(id INTEGER PRIMARY KEY,patient_id TEXT,encounter_id TEXT,proc_date TEXT,code TEXT,description TEXT,reason TEXT);
    CREATE TABLE labs(id INTEGER PRIMARY KEY,patient_id TEXT,encounter_id TEXT,chart_date TEXT,name TEXT,value TEXT,unit TEXT,ref_low TEXT,ref_high TEXT,flag TEXT);
    CREATE TABLE cases(id INTEGER PRIMARY KEY,source TEXT,pmid TEXT,title TEXT,pub_date TEXT,age TEXT,gender TEXT,journal TEXT,summary TEXT);
    CREATE TABLE inec_agg(provincia TEXT,sexo TEXT,grupo_edad TEXT,sector TEXT,especialidad TEXT,cie10 TEXT,egresos INT,suma_dias REAL,fallecidos INT);''')
    # Synthea imports
    s=RAW/'synthea'; pats={}; orgs={}
    if (s/'organizations.csv').exists():
        for r in rows(s/'organizations.csv'): orgs[r['Id']]=r['NAME']
    for r in rows(s/'patients.csv'):
        pid='synthea_'+r['Id']; pats[r['Id']]=pid; name=(clean_name(r['FIRST'])+' '+clean_name(r['LAST'])).strip()
        c.execute('INSERT INTO patients(id,source,display_name,gender,age,status,search_text) VALUES(?,?,?,?,?,?,?)',(pid,'synthea',name,{'F':'Mujer','M':'Hombre'}.get(r['GENDER']),age(r['BIRTHDATE'],r['DEATHDATE']), 'Fallecido' if val(r['DEATHDATE']) else 'Seguimiento activo',name))
    enc={}
    for r in rows(s/'encounters.csv'):
        p=pats.get(r['PATIENT']); eid='synthea_'+r['Id']; enc[r['Id']]=eid
        if p:c.execute('INSERT INTO encounters VALUES(?,?,?,?,?,?,?,?)',(eid,p,r['START'],r['STOP'],r['ENCOUNTERCLASS'],r.get('REASONDESCRIPTION'),None,orgs.get(r.get('ORGANIZATION'),r.get('ORGANIZATION'))))
    for r in rows(s/'conditions.csv'):
        p=pats.get(r['PATIENT']);
        if p:c.execute('INSERT INTO diagnoses(patient_id,encounter_id,code,code_system,description,start_date,end_date) VALUES(?,?,?,?,?,?,?)',(p,enc.get(r['ENCOUNTER']),r['CODE'],r['SYSTEM'],r['DESCRIPTION'],r['START'],r['STOP']))
    for r in rows(s/'medications.csv'):
        p=pats.get(r['PATIENT']);
        if p:c.execute('INSERT INTO medications(patient_id,encounter_id,drug,reason,start_date,end_date) VALUES(?,?,?,?,?,?)',(p,enc.get(r['ENCOUNTER']),r['DESCRIPTION'],r.get('REASONDESCRIPTION'),r['START'],r['STOP']))
    for r in rows(s/'procedures.csv'):
        p=pats.get(r['PATIENT']);
        if p:c.execute('INSERT INTO procedures(patient_id,encounter_id,proc_date,code,description,reason) VALUES(?,?,?,?,?,?)',(p,enc.get(r['ENCOUNTER']),r['START'],r['CODE'],r['DESCRIPTION'],r.get('REASONDESCRIPTION')))
    labs=defaultdict(list)
    for r in rows(s/'observations.csv'):
        if r['CATEGORY'] in ('vital-signs','laboratory') and r['PATIENT'] in pats: labs[pats[r['PATIENT']]].append((r['DATE'],enc.get(r['ENCOUNTER']),r['DESCRIPTION'],r['VALUE'],r['UNITS']))
    for p,items in labs.items():
        for x in sorted(items,reverse=True)[:200]:c.execute('INSERT INTO labs(patient_id,chart_date,encounter_id,name,value,unit) VALUES(?,?,?,?,?,?)',(p,x[0],x[1],x[2],x[3],x[4]))
    # MIMIC pipeline implemented below
    conn=c
    mimic=RAW/'mimic_iv_demo/mimic-iv-clinical-database-demo-2.2/hosp'
    if mimic.exists():
        rd=lambda f: rows(mimic/(f+'.csv.gz'))
        patients={}
        for r in rd('patients'):
            p='mimic_'+r['subject_id']; patients[r['subject_id']]=p
            conn.execute('INSERT OR IGNORE INTO patients(id,source,display_name,gender,age,status,search_text) VALUES(?,?,?,?,?,?,?)',(p,'mimic','Paciente MIMIC #'+r['subject_id'],{'F':'Mujer','M':'Hombre'}.get(r['gender']),int(r['anchor_age'] or 0),'Fallecido' if val(r['dod']) else 'Alta / Vivo','MIMIC '+r['subject_id']))
        adm={}
        for r in rd('admissions'):
            p=patients.get(r['subject_id']); eid='mimic_'+r['hadm_id']; adm[r['hadm_id']]=eid
            if p:
                conn.execute('INSERT INTO encounters VALUES(?,?,?,?,?,?,?,?)',(eid,p,r['admittime'],r['dischtime'],r['admission_type'],r.get('admission_location'),r.get('discharge_location'),r.get('discharge_location')))
                if r['hospital_expire_flag']=='1':conn.execute("UPDATE patients SET status='Fallecido' WHERE id=?",(p,))
        dx={(r['icd_code'],r['icd_version']):r['long_title'] for r in rd('d_icd_diagnoses')}
        for r in rd('diagnoses_icd'):
            p=patients.get(r['subject_id']);
            if p:conn.execute('INSERT INTO diagnoses(patient_id,encounter_id,code,code_system,description,seq_num) VALUES(?,?,?,?,?,?)',(p,adm.get(r['hadm_id']),r['icd_code'],'ICD-'+r['icd_version'],dx.get((r['icd_code'],r['icd_version'])),r['seq_num']))
        for r in rd('prescriptions'):
            p=patients.get(r['subject_id']);
            if p:conn.execute('INSERT INTO medications(patient_id,encounter_id,drug,dose,route,start_date,end_date) VALUES(?,?,?,?,?,?,?)',(p,adm.get(r['hadm_id']),r['drug'],r.get('dose_val_rx')+' '+(r.get('dose_unit_rx') or '') if r.get('dose_val_rx') else None,r['route'],r['starttime'],r['stoptime']))
        px={(r['icd_code'],r['icd_version']):r['long_title'] for r in rd('d_icd_procedures')}
        for r in rd('procedures_icd'):
            p=patients.get(r['subject_id']);
            if p:conn.execute('INSERT INTO procedures(patient_id,encounter_id,proc_date,code,description) VALUES(?,?,?,?,?)',(p,adm.get(r['hadm_id']),r['chartdate'],r['icd_code'],px.get((r['icd_code'],r['icd_version']))))
        li={r['itemid']:r['label'] for r in rd('d_labitems')}; labbuf=defaultdict(list)
        for r in rd('labevents'):
            p=patients.get(r['subject_id'])
            if p:labbuf[p].append((r['charttime'],adm.get(r['hadm_id']),li.get(r['itemid']),r['value'],r['valueuom'],r['ref_range_lower'],r['ref_range_upper'],r['flag']))
        for p,items in labbuf.items():
            for x in sorted(items,key=lambda a:a[0] or '',reverse=True)[:200]:conn.execute('INSERT INTO labs(patient_id,encounter_id,chart_date,name,value,unit,ref_low,ref_high,flag) VALUES(?,?,?,?,?,?,?,?,?)',(p,*x))
    # PubMed XML
    xml=RAW/'pubmed_recent_cases/pubmed_case_reports_2025_2026.xml'
    if xml.exists():
        for art in ET.parse(xml).iter('PubmedArticle'):
            get=lambda path: ''.join(art.findtext(path) or '' for _ in [0])
            title=art.findtext('.//ArticleTitle') or ''; pmid=art.findtext('.//PMID'); journal=art.findtext('.//Journal/Title')
            dt=art.find('.//PubDate'); pub=''
            if dt is not None: pub='-'.join([dt.findtext('Year') or '',(dt.findtext('Month') or ''),(dt.findtext('Day') or '')]).strip('-')
            abstract=[]
            for el in art.findall('.//Abstract/AbstractText'):abstract.append(((el.get('Label') or el.get('NlmCategory') or '').strip()+': ' if el.get('Label') or el.get('NlmCategory') else '')+''.join(el.itertext()))
            conn.execute('INSERT INTO cases(source,pmid,title,pub_date,journal,summary) VALUES(?,?,?,?,?,?)',('pubmed_2025_2026',pmid,title,pub,journal,'\n'.join(abstract)))
    jp=RAW/'pmc_patients/PMC-Patients-V2.json'
    if jp.exists():
        with jp.open(encoding='utf8') as f:
            data=json.load(f)
        for r in data:
            a=r.get('age');
            if isinstance(a,list):
                try:a=f"{int(float(a[0][0]))} años" if a and isinstance(a[0],list) else str(a)
                except Exception:a=str(a)
            patient=r.get('patient',''); summary=patient.get('summary','') if isinstance(patient,dict) else patient
            conn.execute('INSERT INTO cases(source,pmid,title,pub_date,age,gender,summary) VALUES(?,?,?,?,?,?,?)',('pmc_patients',r.get('PMID'),r.get('title'),r.get('pub_date'),a,r.get('gender'),str(summary)))
    # INEC aggregate
    ip=RAW/'inec_2024/inec_egresos_hospitalarios_2024.csv'
    agg=defaultdict(lambda:[0,0.,0])
    if ip.exists():
        with open(ip,'rt',encoding='utf-8-sig',newline='') as f:
            for r in csv.DictReader(f,delimiter=';'):
                try:
                    n=int(float(r.get('edad') or 0)); unit=(r.get('cod_edad') or '').strip().upper()
                    years=n if (unit.startswith('AÑ') or unit.startswith('AN') or unit=='1') else (n/12 if (unit.startswith('MES') or unit=='2') else n/365)
                    group='< 1 año' if years<1 else '1-14 años' if years<15 else '15-29 años' if years<30 else '30-44 años' if years<45 else '45-64 años' if years<65 else '65+ años'
                    key=(val(r.get('prov_ubi')),val(r.get('sexo')),group,val(r.get('sector')),val(r.get('esp_egrpa')),val(r.get('cau_cie10')))
                    z=agg[key]; z[0]+=1; z[1]+=float(r.get('dia_estad') or 0); z[2]+=int('FALLECIDO' in (r.get('con_egrpa') or '').upper())
                except Exception: continue
    conn.executemany('INSERT INTO inec_agg VALUES(?,?,?,?,?,?,?,?,?)',[( *k,*v) for k,v in agg.items()])
    conn.executescript('''CREATE VIRTUAL TABLE cases_fts USING fts5(title,summary,content='cases',content_rowid='id'); INSERT INTO cases_fts(rowid,title,summary) SELECT id,title,summary FROM cases;
    CREATE INDEX idx_enc_patient ON encounters(patient_id); CREATE INDEX idx_dx_patient ON diagnoses(patient_id); CREATE INDEX idx_med_patient ON medications(patient_id); CREATE INDEX idx_proc_patient ON procedures(patient_id); CREATE INDEX idx_labs_patient_date ON labs(patient_id,chart_date); CREATE INDEX idx_cases_srcdate ON cases(source,pub_date); CREATE INDEX idx_inec_filters ON inec_agg(provincia,sexo,grupo_edad,sector);''')
    conn.execute('''UPDATE patients SET encounters_count=(SELECT count(*) FROM encounters e WHERE e.patient_id=patients.id),diagnoses_count=(SELECT count(*) FROM diagnoses d WHERE d.patient_id=patients.id),medications_count=(SELECT count(*) FROM medications m WHERE m.patient_id=patients.id),labs_count=(SELECT count(*) FROM labs l WHERE l.patient_id=patients.id),primary_diagnosis=(SELECT description FROM diagnoses d WHERE d.patient_id=patients.id LIMIT 1),search_text=coalesce(display_name,'')||' '||coalesce((SELECT group_concat(distinct description) FROM diagnoses d WHERE d.patient_id=patients.id),'')||' '||coalesce((SELECT group_concat(distinct drug) FROM medications m WHERE m.patient_id=patients.id),'')''')
    conn.commit(); print('Built',DB, 'patients',conn.execute('select count(*) from patients').fetchone()[0], 'cases',conn.execute('select count(*) from cases').fetchone()[0], 'INEC aggregates',conn.execute('select count(*) from inec_agg').fetchone()[0]); conn.close()
if __name__=='__main__': build()
