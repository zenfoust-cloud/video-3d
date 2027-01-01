#!/usr/bin/env bash
# Render seluruh film dengan beberapa proses paralel; aman dijalankan ulang untuk melanjutkan.
# Pakai: ./render_semua.sh <python> <folder-kerja> <folder-frame> [jumlah-proses]
cd "$(dirname "$0")"; n=${4:-4}
for ((i = 0; i < n; i++)); do "$1" -W ignore render.py "$2" "$3" --bagian "$i/$n" --utas 1 > "$2/render_$i.log" 2>&1 & done
wait
