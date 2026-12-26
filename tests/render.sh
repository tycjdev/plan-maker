#!/bin/bash
# Quick photos of test scenes, side by side: render.sh <folder> <name>...   reads name.json, writes name.jpg and name.log
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; H="$(cygpath -m "$(dirname "$0")/..")"; W="$1"; shift
for n in "$@"; do ( s=$SECONDS; timeout 200 "$B" -b --factory-startup -Y -P "$H/render/house.py" -- "$W/$n.json" "$W/$n.jpg" --quick > "$W/$n.log" 2>&1; echo "$n $((SECONDS-s)) s"; grep -v "Sample\|HIPEW\|^$" "$W/$n.log" | grep -A8 "Traceback\|Error " | head -14 ) & done; wait
