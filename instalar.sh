#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

for cmd in python3 node npm curl unzip; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: falta la herramienta '$cmd'. Instálala antes de continuar."
    exit 1
  fi
done

echo "=== Paso 1/4: Descargando bases de datos clínicas públicas ==="
bash scripts/download_data.sh

echo "=== Paso 2/4: Construyendo base de datos SQLite (data/clinica.db) ==="
python3 scripts/build_db.py

echo "=== Paso 3/4: Traduciendo contenido clínico al español ==="
python3 scripts/translate_db.py

echo "=== Paso 4/4: Instalando y compilando interfaz web ==="
(cd frontend && npm install && npm run build)

echo ""
echo "Instalación completada. Para abrir la aplicación ejecuta:"
echo "  ./iniciar.sh"
