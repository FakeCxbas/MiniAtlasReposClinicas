# Atlas de Historiales Clínicos

Aplicación web local en español diseñada para estudiantes de medicina. Permite explorar expedientes clínicos completos (diagnósticos, medicamentos recetados, laboratorios, procedimientos y evolución cronológica), buscar entre más de 250,000 casos clínicos reales publicados en PubMed y analizar estadísticas hospitalarias reales.

## Funcionalidades principales

1. **Pacientes paso a paso (MIMIC-IV Demo + Synthea)**
   - 212 expedientes clínicos completos (100 pacientes reales desidentificados de hospitalización/UCI y 112 pacientes con seguimiento longitudinal).
   - Línea de tiempo cronológica con ingresos, consultas y condición al egreso.
   - Tablas de diagnósticos, medicamentos recetados (dosis, vía y fechas), laboratorios (con filtro de valores alterados) y procedimientos.
   - Panel lateral interactivo: al hacer clic en cualquier consulta, enfermedad, medicamento, laboratorio o procedimiento, muestra exactamente qué ocurrió en esa visita junto con una explicación médica en español (MedlinePlus NIH y Wikipedia en español) y casos reales relacionados.

2. **Casos clínicos reales (PubMed 2025–2026 + PMC-Patients V2)**
   - Más de 250,400 casos clínicos reales anonimizados con búsqueda instantánea en español (SQLite FTS5).
   - Los 200 casos recientes de PubMed (2025–2026) vienen pre-traducidos al español; cualquier caso del archivo PMC-Patients se traduce bajo demanda y se almacena en caché local.
   - Acceso directo al artículo original en PubMed mediante su PMID.

3. **Estadísticas Hospitalarias Ecuador (INEC 2024)** *(opcional)*
   - Panel interactivo sobre los 1,132,667 egresos hospitalarios reales del INEC (Ecuador, 2024).
   - Filtros combinables por provincia, sexo, grupo de edad y sector (público/privado).
   - Indicadores de estancia promedio, mortalidad hospitalaria, Top 15 diagnósticos CIE-10 (clicables para explicación médica) y Top 10 especialidades.

## Requisitos

- **Python 3.10+** (solo biblioteca estándar; no requiere `pip install`)
- **Node.js 18+** y `npm`
- `curl` y `unzip`
- ~2.5 GB de espacio libre en disco para descargar y construir la base de datos local

## Guía rápida de instalación y uso

### 1. Clonar el repositorio

```bash
git clone https://github.com/FakeCxbas/atlas-historiales-clinicos.git
cd atlas-historiales-clinicos
```

### 2. (Opcional) Agregar los datos del INEC Ecuador 2024

Si cuentas con el archivo oficial de egresos hospitalarios del INEC (`inec_egresos_hospitalarios_2024.csv`), colócalo antes de instalar en:

```text
data/raw/inec_2024/inec_egresos_hospitalarios_2024.csv
```

*(Si no lo agregas, las pestañas 1 y 2 funcionarán normalmente sin ningún problema).*

### 3. Ejecutar la instalación (una sola vez)

```bash
chmod +x instalar.sh iniciar.sh scripts/download_data.sh
./instalar.sh
```

Este script realiza automáticamente cuatro pasos:
1. Descarga las bases públicas (MIMIC-IV Demo v2.2, Synthea CSV, PMC-Patients V2 y 200 casos recientes de PubMed).
2. Construye la base de datos local `data/clinica.db` (SQLite con índice FTS5).
3. Traduce todos los términos clínicos y casos recientes al español (conservando intactos los nombres de los pacientes).
4. Instala dependencias y compila la interfaz web.

### 4. Abrir la aplicación

Cada vez que quieras estudiar, ejecuta:

```bash
./iniciar.sh
```

El servidor arrancará en **http://localhost:8000** y abrirá el navegador automáticamente. Para detenerlo, presiona `Ctrl + C` en la terminal.

## Arquitectura del proyecto

```text
.
├── backend/
│   └── server.py            # Servidor HTTP + API JSON en Python puro (stdlib) con caché de traducciones y glosario
├── frontend/
│   └── src/
│       ├── App.jsx          # Navegación principal en 3 vistas
│       └── components/
│           ├── PatientsView.jsx   # Expedientes paso a paso (MIMIC-IV + Synthea)
│           ├── CasesView.jsx      # Buscador de 250k casos clínicos reales en español
│           ├── InecView.jsx       # Panel estadístico hospitalario INEC 2024
│           └── MedicalDrawer.jsx  # Panel lateral de detalle de visita y explicación médica
├── scripts/
│   ├── download_data.sh     # Descarga reproducible de datasets públicos
│   ├── build_db.py          # ETL hacia SQLite (data/clinica.db) + índice FTS5
│   └── translate_db.py      # Traducción por lotes al español con caché persistente
├── instalar.sh              # Instalador en un solo comando
└── iniciar.sh               # Lanzador local en http://localhost:8000
```

## Fuentes de datos y licencias

- **MIMIC-IV Clinical Database Demo v2.2** — PhysioNet / MIT Laboratory for Computational Physiology (ODbL 1.0).
- **Synthea Sample Dataset** — MITRE Corporation (Apache 2.0).
- **PMC-Patients V2** — Zhao et al., PubMed Central (CC BY-NC-SA 4.0).
- **PubMed Case Reports (2025–2026)** — NCBI E-utilities (acceso abierto).
- **Registro Estadístico de Camas y Egresos Hospitalarios 2024** — INEC Ecuador (datos abiertos).

## Aviso académico

Esta herramienta tiene fines exclusivamente educativos y de apoyo al estudio médico. Todos los expedientes son públicos, sintéticos o desidentificados; no sustituye guías clínicas oficiales ni criterio médico profesional.
