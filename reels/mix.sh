#!/bin/bash
# Mix voiceover + music (music ducked under the voice), mux onto the silent render.
# usage: reels/mix.sh reels/r1 voice.mp3 music.mp3 [duration=44]
set -e
D="$1"; VO="$2"; MU="$3"; DUR="${4:-44}"; ID=$(basename "$D")
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FO=$(python3 -c "print(max(0,$DUR-1.7))")
ffmpeg -y -loglevel error -i "$VO" -i "$MU" -filter_complex "\
[0:a]aresample=48000,apad=whole_dur=$DUR,asplit=2[vo][vo2];\
[1:a]aresample=48000,atrim=0:$DUR,afade=t=in:d=0.4,afade=t=out:st=$FO:d=1.7,volume=0.9[mu];\
[mu][vo]sidechaincompress=threshold=0.03:ratio=10:attack=20:release=350:makeup=1[duck];\
[duck][vo2]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9[out]" -map "[out]" -c:a pcm_s16le "$D/mix.wav"
ffmpeg -y -loglevel error -i "$D/silent.mp4" -i "$D/mix.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -shortest -movflags +faststart "$ROOT/public/reels/$ID.mp4"
echo "ok $ROOT/public/reels/$ID.mp4"
