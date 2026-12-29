#!/usr/bin/env bash
# Instala el cerebro autónomo en el cron de esta máquina.
# Ejecutar una vez:  bash cerebro_autonomo/instalar_cron.sh
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PY="$(command -v python3)"

echo "Motor: $DIR/motor.py"
echo "Python: $PY"

# 1) Parte diario a las 07:00 y envío de hasta 5 correos a las 07:05
LINEA1="0 7 * * * cd $DIR && $PY motor.py informe >> cron.log 2>&1"
LINEA2="5 7 * * * cd $DIR && $PY motor.py emails --enviar 5 >> cron.log 2>&1"

( crontab -l 2>/dev/null | grep -v "cerebro_autonomo/motor.py" ; echo "$LINEA1" ; echo "$LINEA2" ) | crontab -

echo
echo "Instalado. Tareas activas:"
crontab -l | grep motor.py
echo
echo "El envío solo ocurre si existe datos/.autorizado (autorización del propietario)."
echo "Sin esa autorización, cada ejecución genera los .eml y se detiene."
