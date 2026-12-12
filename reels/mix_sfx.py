"""Mix voice + ducked music + timed sound effects, and mux onto the silent render.
usage: python3 reels/mix_sfx.py reels/<id> <duration>
expects reels/<id>/audio/{voice,music}.mp3 and reels/<id>/sfx.json:
  {"files": {"whoosh": "audio/whoosh.mp3", ...}, "events": [["whoosh", 5.15, -8], ...]}  # name, start sec, gain dB"""
import json
import os
import subprocess
import sys

d = os.path.abspath(sys.argv[1]); dur = float(sys.argv[2]); rid = os.path.basename(d)
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = json.load(open(os.path.join(d, 'sfx.json')))
inputs = ['-i', os.path.join(d, 'audio/voice.mp3'), '-i', os.path.join(d, 'audio/music.mp3')]
names = list(cfg['files']); idx = {}
for n in names:
    idx[n] = len(inputs) // 2; inputs += ['-i', os.path.join(d, cfg['files'][n])]
fo = max(0, dur - 1.8)
ST = 'aresample=48000,aformat=channel_layouts=stereo'
# voice centred in stereo; music -8 dB, gently ducked (3:1) while the voice speaks
f = [f'[0:a]{ST},apad=whole_dur={dur},asplit=2[vo][vo2]',
     f'[1:a]{ST},atrim=0:{dur},afade=t=in:d=0.3,afade=t=out:st={fo}:d=1.8,volume=-8dB[mu]',
     '[mu][vo]sidechaincompress=threshold=0.05:ratio=3:attack=40:release=450:knee=4[duck]']
# split each sfx input as many times as used
uses = {}
for n, t, g in cfg['events']: uses.setdefault(n, []).append((t, g))
labels = []
for n, ev in uses.items():
    outs = ''.join(f'[{n}{i}]' for i in range(len(ev)))
    f.append(f'[{idx[n]}:a]{ST},asplit={len(ev)}{outs}' if len(ev) > 1 else f'[{idx[n]}:a]{ST}[{n}0]')
    for i, (t, g) in enumerate(ev):
        ms = int(t * 1000); lab = f's{n}{i}'
        f.append(f'[{n}{i}]volume={g}dB,adelay={ms}|{ms}[{lab}]'); labels.append(f'[{lab}]')
f.append(f'[duck][vo2]{"".join(labels)}amix=inputs={2 + len(labels)}:duration=first:normalize=0,alimiter=limit=0.89:attack=5:release=60:level=disabled[out]')
pre, wav = os.path.join(d, 'premix.wav'), os.path.join(d, 'mix.wav')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex', ';'.join(f), '-map', '[out]', '-t', str(dur), '-c:a', 'pcm_s24le', pre], check=True)
# two-pass linear loudnorm: -14 LUFS, true peak <= -1.5 dBTP, no pumping, stays 48 kHz
LN = 'loudnorm=I=-14:TP=-1.5:LRA=11'
r = subprocess.run(['ffmpeg', '-hide_banner', '-i', pre, '-af', LN + ':print_format=json', '-f', 'null', '-'], capture_output=True, text=True)
m = json.loads(r.stderr[r.stderr.rindex('{'):r.stderr.rindex('}') + 1])
ln2 = (f"{LN}:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
       f":measured_thresh={m['input_thresh']}:offset={m['target_offset']},aresample=48000")
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', pre, '-af', ln2, '-c:a', 'pcm_s24le', wav], check=True)
os.remove(pre)
out = os.path.join(root, 'public', 'reels', f'{rid}.mp4')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', os.path.join(d, 'silent.mp4'), '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
                '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart', out], check=True)
print('ok', out)
