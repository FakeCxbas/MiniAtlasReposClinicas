#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
PORT="${PORT:-8000}"

if [ ! -f "data/clinica.db" ] || [ ! -d "frontend/dist" ]; then
  echo "Falta completar la instalación inicial. Ejecuta primero:"
  echo "  ./instalar.sh"
  exit 1
fi

echo "Iniciando Atlas de Historiales Clínicos en http://localhost:${PORT}"
echo "Presiona Ctrl+C para detener el servidor."

if command -v xdg-open >/dev/null 2>&1; then
  (sleep 1.5 && xdg-open "http://localhost:${PORT}" >/dev/null 2>&1) &
elif command -v open >/dev/null 2>&1; then
  (sleep 1.5 && open "http://localhost:${PORT}" >/dev/null 2>&1) &
fi

exec python3 backend/server.py
