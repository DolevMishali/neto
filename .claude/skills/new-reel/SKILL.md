---
name: new-reel
description: Produce a new 30–45s Hebrew explainer reel for Neto (ElevenLabs voice + music, animated captions) and add it to the Reels tab.
---

# New reel

1. **Script (Hebrew, 80–100 words, ~40s).** Hook in the first 2s ("רגע, לפני שאתם גוללים..."), one idea, concrete examples, ends with a call to a Neto tool/lesson. Only facts that are verified (see CLAUDE.md → Content accuracy). Numbers in digits. Use eleven_v4 audio tags sparingly: `[excited] [curious] [warmly] [short pause]`.
2. **Voice:** ElevenLabs `creative_generate_speech`, model `eleven_v4`, voice Maya `DwEX1bYIaaaG9Hn19vOi`, on one flow (create the flow first). Then `creative_get_flow_run_status` once → it returns per-word timings (`words`) — save them.
3. **Music:** `creative_generate_in_flow`, node `music`, model `eleven_music_v2_5`, generations_count 1, prompt starting "Instrumental only, no vocals", ~105 BPM, sparse under voiceover, length ≥ reel.
3b. **Sound effects (recommended):** 2–4 `sfx` nodes (`eleven_text_to_sound_v3`): transition whoosh, coin/UI pop, riser→impact. Time them in `reels/<id>/sfx.json` and mix with `reels/mix_sfx.py` (see reels/r3).
4. **Get the audio files.** If the sandbox can't download from elevenlabsusercontent.com, immediately send Dolev the direct download links (`master_url` from `creative_get_flow_run_status`) for every file and keep building visuals while he uploads them. Don't wait for approval on generation — Dolev prefers you proceed. Put them in `reels/<id>/audio/` (git-ignored).
5. **Captions:** copy `reels/r1/words.py` → `reels/<id>/`, paste the word timings, hand-chunk the phrases (2–4 words per line, break on punctuation), run it → `caps.json`.
6. **Visuals:** copy `reels/r1/reel.html` → `reels/<id>/reel.html`. Keep the frame: brand top-right, topic pill top-left, captions at y≈1240 (active word yellow), **bottom ~420px empty** (app overlay). Replace scenes `s1..s7` with ones matching the script; every animation must be a pure function of `t` inside `seek(t)`. Brand palette: bg #0b0d1a, yellow #f5b400, blue #7b93ff, green #3cc48a, orange #ff8a5b, purple #b58cff, red #ff5d73.
7. **Check frames before rendering:** `python3 reels/shot.py reels/<id> 1.5 8 15 25 35 43` and look at them (busiest moments). Fix, re-shoot.
8. **Render + mix:** `python3 reels/render.py reels/<id> <duration>` then `reels/mix.sh reels/<id> audio/voice.mp3 audio/music.mp3 <duration>` → `public/reels/<id>.mp4`. Poster: a strong frame resized to 540×960 → `public/reels/<id>.jpg`.
9. **Register:** add an entry to `REELS` in `src/js/content/reels.js` (id, src, poster, title, sub, topic, tool, toolName, date, end question `q`). Add English strings to `i18n/dict.json`, run `./scripts/build.sh` and `python3 tests/e2e.py he`.
