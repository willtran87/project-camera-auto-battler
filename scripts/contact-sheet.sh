#!/usr/bin/env sh
# Tiles rendered portraits into blender/preview/<name>.png for a quick look.
#   sh scripts/contact-sheet.sh <name> <cols> <colour> file...
name=$1; cols=$2; colour=$3; shift 3
mkdir -p blender/preview
set -- $(for f in "$@"; do printf -- '-i %s ' "$f"; done)
n=$(( $# / 2 )); in=""; i=0
while [ $i -lt $n ]; do in="$in[$i]scale=300:300[s$i];"; i=$((i+1)); done
tags=""; i=0; layout=""
while [ $i -lt $n ]; do tags="$tags[s$i]"; layout="$layout$([ $i -gt 0 ] && echo '|')$(( (i%cols)*300 ))_$(( (i/cols)*300 ))"; i=$((i+1)); done
rows=$(( (n+cols-1)/cols ))
ffmpeg -y -loglevel error "$@" -f lavfi -i "color=$colour:s=$((cols*300))x$((rows*300))" -filter_complex "${in}${tags}xstack=inputs=$n:layout=$layout:fill=black@0[g];[$n][g]overlay" -frames:v 1 "blender/preview/$name.png"
