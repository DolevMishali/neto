"""Promo mix: 3 voice clips, 2 music beds (trailer + pop), ducking, SFX. usage: python3 reels/promo/mix.py"""
import os
import subprocess

D = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(D, 'audio'); R3 = os.path.join(D, '..', 'r3', 'audio')
ROOT = os.path.dirname(os.path.dirname(D)); DUR = 53.5
inp = []
def I(p): inp.extend(['-i', p]); return len(inp)//2 - 1
vt, vm, vp = I(f'{A}/trailer.mp3'), I(f'{A}/maya.mp3'), I(f'{A}/tag.mp3')
mt, mp = I(f'{A}/music_trailer.mp3'), I(f'{A}/music_pop.mp3')
sc, la, tp = I(f'{A}/scratch.mp3'), I(f'{A}/laugh.mp3'), I(f'{A}/tap.mp3')
wh, po, ri = I(f'{R3}/whoosh.mp3'), I(f'{R3}/pop.mp3'), I(f'{R3}/riser.mp3')
d = lambda s: f'adelay={int(s*1000)}|{int(s*1000)}'
F = [f'[{vt}:a]aresample=48000,{d(0.6)}[v1]', f'[{vm}:a]aresample=48000,{d(19.6)}[v2]', f'[{vp}:a]aresample=48000,{d(45.6)}[v3]',
     f'[v1][v2][v3]amix=inputs=3:duration=longest:normalize=0,apad=whole_dur={DUR},asplit=2[vo][vo2]',
     f'[{mt}:a]aresample=48000,asplit=2[mta][mtb]',
     '[mta]atrim=0:19.3,afade=t=out:st=19.15:d=0.15,volume=0.95[m1]',
     f'[mtb]atrim=0:5.6,afade=t=in:d=0.2,afade=t=out:st=4.9:d=0.7,volume=0.8,{d(45.35)}[m2]',
     f'[{mp}:a]aresample=48000,asplit=2[mpa][mpb]',
     f'[mpa]atrim=0:25.9,afade=t=in:d=0.08,afade=t=out:st=25.5:d=0.4,{d(19.5)}[m3]',
     f'[mpb]atrim=0:2.8,afade=t=in:d=0.1,afade=t=out:st=2.0:d=0.8,{d(50.75)}[m4]',
     f'[m1][m2][m3][m4]amix=inputs=4:duration=longest:normalize=0,apad=whole_dur={DUR}[mus]',
     '[mus][vo]sidechaincompress=threshold=0.03:ratio=7:attack=15:release=300:makeup=1[duck]']
ev = [(sc, 19.12, -2), (la, 50.7, -5), (tp, 27.95, -4), (ri, 10.35, -7),
      (wh, 22.05, -6), (wh, 35.75, -7), (wh, 37.45, -7), (wh, 42.75, -6), (wh, 45.3, -8),
      (po, 23.9, -6), (po, 28.45, -8), (po, 29.36, -8), (po, 34.56, -8), (po, 40.9, -8), (po, 48.6, -6), (po, 25.6, -9)]
uses = {}
for i, (src, t, g) in enumerate(ev): uses.setdefault(src, []).append((i, t, g))
labs = []
for src, lst in uses.items():
    outs = ''.join(f'[s{i}]' for i, _, _ in lst)
    F.append(f'[{src}:a]aresample=48000,asplit={len(lst)}{outs}' if len(lst) > 1 else f'[{src}:a]aresample=48000[s{lst[0][0]}]')
    for i, t, g in lst: F.append(f'[s{i}]volume={g}dB,{d(t)}[e{i}]'); labs.append(f'[e{i}]')
F.append(f'[duck][vo2]{"".join(labs)}amix=inputs={2+len(labs)}:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=10[out]')
wav = os.path.join(D, 'mix.wav')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *inp, '-filter_complex', ';'.join(F), '-map', '[out]', '-t', str(DUR), '-c:a', 'pcm_s16le', wav], check=True)
out = os.path.join(ROOT, 'marketing', 'neto-promo.mp4'); os.makedirs(os.path.dirname(out), exist_ok=True)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', os.path.join(D, 'silent.mp4'), '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], check=True)
print('ok', out)
