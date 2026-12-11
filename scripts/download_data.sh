#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p data/raw/mimic_iv_demo data/raw/synthea data/raw/pmc_patients data/raw/pubmed_recent_cases data/raw/inec_2024

echo "[1/4] Descargando MIMIC-IV Clinical Database Demo v2.2 (PhysioNet)..."
if [ ! -d "data/raw/mimic_iv_demo/mimic-iv-clinical-database-demo-2.2" ]; then
  curl -fSL -C - -o data/raw/mimic_iv_demo/mimic-iv-clinical-database-demo-2.2.zip \
    "https://physionet.org/static/published-projects/mimic-iv-demo/mimic-iv-clinical-database-demo-2.2.zip"
  unzip -q -o data/raw/mimic_iv_demo/mimic-iv-clinical-database-demo-2.2.zip -d data/raw/mimic_iv_demo/
else
  echo "  Ya existe, omitiendo."
fi

echo "[2/4] Descargando Synthea Sample Dataset (CSV)..."
if [ ! -f "data/raw/synthea/patients.csv" ]; then
  curl -fSL -C - -o data/raw/synthea/synthea_sample_data_csv_latest.zip \
    "https://synthetichealth.github.io/synthea-sample-data/downloads/latest/synthea_sample_data_csv_latest.zip"
  unzip -q -o data/raw/synthea/synthea_sample_data_csv_latest.zip -d data/raw/synthea/
else
  echo "  Ya existe, omitiendo."
fi

echo "[3/4] Descargando PMC-Patients V2 (Hugging Face, ~799 MB)..."
if [ ! -f "data/raw/pmc_patients/PMC-Patients-V2.json" ]; then
  curl -fSL -C - -o data/raw/pmc_patients/PMC-Patients-V2.json \
    "https://huggingface.co/datasets/zhengyun21/PMC-Patients/resolve/main/PMC-Patients-V2.json"
else
  echo "  Ya existe, omitiendo."
fi

echo "[4/4] Descargando 200 reportes de casos clínicos recientes 2025-2026 (PubMed)..."
if [ ! -f "data/raw/pubmed_recent_cases/pubmed_case_reports_2025_2026.xml" ]; then
  IDS=$(curl -fsSL -G "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi" \
    --data-urlencode 'db=pubmed' \
    --data-urlencode 'term="Case Reports"[pt] AND "free full text"[sb] AND ("2025/01/01"[dp] : "2026/12/31"[dp])' \
    --data-urlencode 'retmax=200' \
    --data-urlencode 'sort=pub+date' \
    --data-urlencode 'retmode=json' | python3 -c "import sys,json; print(','.join(json.load(sys.stdin)['esearchresult']['idlist']))")
  curl -fsSL -X POST "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi" \
    -d "db=pubmed&retmode=xml&id=$IDS" \
    -o data/raw/pubmed_recent_cases/pubmed_case_reports_2025_2026.xml
else
  echo "  Ya existe, omitiendo."
fi

echo "Descarga de bases públicas finalizada."
if [ ! -f "data/raw/inec_2024/inec_egresos_hospitalarios_2024.csv" ]; then
  echo "Nota opcional: si deseas activar la pestaña Ecuador (INEC 2024), coloca inec_egresos_hospitalarios_2024.csv en data/raw/inec_2024/ antes de construir la base de datos."
fi
