#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1
export ASA_AVVIATORE=1
export NODE_OPTIONS="--max-http-header-size=65536"
trap 'exit 0' INT TERM
while true; do
  node asa.js
  codice=$?
  case $codice in
    0|130|143) break ;;
    42) echo "↻ Riavvio dopo l'aggiornamento..."; sleep 1 ;;
    *) echo "⚠ Il bot si è fermato (codice $codice), riparto tra 3 secondi..."; sleep 3 ;;
  esac
done
