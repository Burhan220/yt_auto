import os, sys, json, subprocess, requests, urllib.parse, time, math, wave, struct, random

W, H = 720, 1600  # ملء شاشة الهاتف 20:9
SPEECH_RATE = "-20%"  # سرعة المتكلم (أبطأ وأوضح)
VOICE = "ar-EG-ShakirNeural"

IS_GITHUB = os.environ.get("GITHUB_ACTIONS") == "true"
WORK_DIR = os.path.abspath("./video_work") if IS_GITHUB else os.path.expanduser("~/video_work")
OUTPUT_DIR = os.path.abspath("./output") if IS_GITHUB else os.path.expanduser("~/storage/downloads/YouTube_Shorts")
os.makedirs(OUTPUT_DIR, exist_ok=True)
os.makedirs(WORK_DIR, exist_ok=True)
FONTS_DIR = os.path.join(WORK_DIR, "fonts")
os.makedirs(FONTS_DIR, exist_ok=True)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
PIXABAY_API_KEY = os.environ.get("PIXABAY_API_KEY")
if not IS_GITHUB and (not GEMINI_API_KEY or not PIXABAY_API_KEY):
    cfg = os.path.join(WORK_DIR, "config.env")
    if os.path.exists(cfg):
        with open(cfg, encoding="utf-8") as f:
            for line in f:
                if "=" in line and not line.strip().startswith("#"):
                    k, v = line.strip().split("=", 1)
                    v = v.strip().strip('"').strip("'")
                    if k == "GEMINI_API_KEY" and not GEMINI_API_KEY: GEMINI_API_KEY = v
                    if k == "PIXABAY_API_KEY" and not PIXABAY_API_KEY: PIXABAY_API_KEY = v

TOPIC = sys.argv[1].strip() if len(sys.argv) > 1 and sys.argv[1].strip() else "AUTO"

def ensure_fonts():
    fonts = {
        "Cairo-Bold.ttf": "https://fonts.gstatic.com/s/cairo/v31/SLXgc1nY6HkvangtZmpQdkhzfH5lkSs2SgRjCAGMQ1z0hGA-W1ToLQ-HmkA.ttf",
        "Poppins-Bold.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Bold.ttf",
    }
    for name, url in fonts.items():
        p = os.path.join(FONTS_DIR, name)
        if not os.path.exists(p) or os.path.getsize(p) < 10000:
            print(f"🔤 تحميل الخط: {name}", flush=True)
            r = requests.get(url, timeout=25)
            r.raise_for_status()
            with open(p, "wb") as f:
                f.write(r.content)

def get_models():
    url = f"https://generativelanguage.googleapis.com/v1beta/models?key={GEMINI_API_KEY}"
    try:
        r = requests.get(url, timeout=12)
        if r.status_code == 200:
            ms = []
            for m in r.json().get("models", []):
                n = m.get("name", "").replace("models/", "")
                if "generateContent" in m.get("supportedGenerationMethods", []) and ("flash" in n or "pro" in n):
                    ms.append(n)
            ms.sort(key=lambda x: (0 if "flash" in x else 1, 1 if ("preview" in x or "thinking" in x) else 0))
            if ms: return ms[:4]
    except Exception:
        pass
    return ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-flash-latest"]

def fallback_data(topic):
    if topic == "AUTO":
        topic = "أسرار مثلث برمودا الغامضة"
    script = (f"هل تعلم أن {topic} يخفي أسراراً مذهلة؟ في هذا الفيديو سنكتشف ثلاث حقائق "
              "قد تغير نظرتك تماماً. الحقيقة الأولى أن العلم لا يزال يدرس تفاصيله بدقة مدهشة. "
              "والثانية أن التفاصيل الصغيرة تصنع فرقاً كبيراً. أما الثالثة فهي أن المعرفة به "
              "تفتح آفاقاً جديدة. شاركنا رأيك في التعليقات ولا تنس الاشتراك.")
    return {
        "topic": topic,
        "title": f"أسرار مذهلة عن {topic}",
        "script": script,
        "keywords": ["ocean", "mystery", "storm"],
        "tags": [topic, "حقائق", "شورتس"]
    }

def generate_data(topic):
    print("🧠 جاري كتابة السكربت والعنوان عبر Gemini...", flush=True)
    topic_instruction = (
        'اختر موضوعاً جديداً ومشوقاً وجذاباً لليوتيوب شورتس بالعربية (مثل أسرار الفضاء، أعماق المحيطات، ظواهر غامضة، حقائق علمية مدهشة) واكتب عنه.'
        if topic == "AUTO" else f'اكتب عن الموضوع التالي: "{topic}".'
    )
    prompt = f'''أنت صانع محتوى محترف ليوتيوب شورتس.
{topic_instruction}
الشروط:
1. المدة 40-50 ثانية عند القراءة الهادئة (حوالي 75-95 كلمة).
2. ابدأ بجملة جذب قوية.
3. استخدم جملاً قصيرة وواضحة، وبدون رموز تعبيرية أو ماركداون.
4. اقترح 3 كلمات إنجليزية بسيطة للبحث عن فيديوهات خلفية في Pixabay.
5. اقترح عنواناً جذاباً قصيراً (أقل من 60 حرفاً) و5 وسوم يوتيوب.
أعد النتيجة حصراً JSON:
{{"topic": "الموضوع", "title": "العنوان", "script": "النص", "keywords": ["k1","k2","k3"], "tags": ["t1","t2"]}}'''

    for model in get_models():
        print(f"⏳ تجربة النموذج: {model}", flush=True)
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={GEMINI_API_KEY}"
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json"}
        }
        try:
            r = requests.post(url, headers={"Content-Type": "application/json"}, json=payload, timeout=(10, 25))
            if r.status_code == 200:
                text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
                return json.loads(text)
            else:
                print(f"⚠️ خطأ {r.status_code} في {model}", flush=True)
        except Exception as e:
            print(f"⚠️ تعذر {model}: {e}", flush=True)
    print("⚡ استخدام بيانات احتياطية فورية...", flush=True)
    return fallback_data(topic)

def generate_voice(script):
    print(f"🎙️ جاري توليد الصوت عبر edge-tts (السرعة {SPEECH_RATE})...", flush=True)
    script_path = os.path.join(WORK_DIR, "script.txt")
    voice_path = os.path.join(WORK_DIR, "voice.mp3")
    with open(script_path, "w", encoding="utf-8") as f:
        f.write(script)
    cmd = ["edge-tts", "--voice", VOICE, f"--rate={SPEECH_RATE}",
           "--file", script_path, "--write-media", voice_path]
    try:
        subprocess.run(cmd, check=True, timeout=120)
    except FileNotFoundError:
        subprocess.run([sys.executable, "-m", "edge_tts", "--voice", VOICE, f"--rate={SPEECH_RATE}",
                        "--file", script_path, "--write-media", voice_path], check=True, timeout=120)
    return voice_path

def build_ass(ass_path):
    """يحتوي على العلامة المائية الذهبية Burhan Qalla فقط بدون ترجمة"""
    ass_header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Watermark,Poppins,40,&H0028D4FF,&H000000FF,&H00140800,&H80000000,-1,0,0,0,100,100,1.5,0,1,1.2,0,3,30,32,72,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    y_base = H - 82
    x_base = W - 31
    with open(ass_path, "w", encoding="utf-8") as f:
        f.write(ass_header)
        f.write(f"Dialogue: 0,0:00:00.00,9:59:59.99,Watermark,,0,0,0,,{{\\an3\\pos({x_base+4},{y_base+4})\\1c&H00081420&\\3c&H00081420&\\bord3.0\\shad0}}Burhan Qalla\n")
        f.write(f"Dialogue: 1,0:00:00.00,9:59:59.99,Watermark,,0,0,0,,{{\\an3\\pos({x_base+2},{y_base+2})\\1c&H000E466E&\\3c&H000E466E&\\bord2.2\\shad0}}Burhan Qalla\n")
        f.write(f"Dialogue: 2,0:00:00.00,9:59:59.99,Watermark,,0,0,0,,{{\\an3\\pos({x_base},{y_base})\\1c&H001898C8&\\3c&H001898C8&\\bord1.6\\shad0}}Burhan Qalla\n")
        f.write(f"Dialogue: 3,0:00:00.00,9:59:59.99,Watermark,,0,0,0,,{{\\an3\\pos({x_base-2},{y_base-2})\\1c&H00B8F5FF&\\3c&H00B8F5FF&\\bord1.1\\shad0}}Burhan Qalla\n")
        f.write(f"Dialogue: 4,0:00:00.00,9:59:59.99,Watermark,,0,0,0,,{{\\an3\\pos({x_base},{y_base})\\1c&H0028D4FF&\\3c&H000C3A5C&\\bord0.9\\shad0}}Burhan Qalla\n")

def get_audio_duration(audio_path):
    cmd = ["ffprobe", "-v", "error", "-show_entries", "format=duration",
           "-of", "default=noprint_wrappers=1:nokey=1", audio_path]
    return float(subprocess.check_output(cmd).decode().strip())

def fetch_scenes(keywords, total_dur):
    print(f"🎞️ جاري جلب مشاهد من Pixabay: {keywords}...", flush=True)
    if not PIXABAY_API_KEY: return None
    query = urllib.parse.quote(" ".join(keywords[:2]))
    url = f"https://pixabay.com/api/videos/?key={PIXABAY_API_KEY}&q={query}&per_page=8&safesearch=true"
    hits = []
    try:
        r = requests.get(url, timeout=15)
        if r.status_code == 200: hits = r.json().get("hits", [])
        if not hits:
            r = requests.get(f"https://pixabay.com/api/videos/?key={PIXABAY_API_KEY}&q=abstract&per_page=5&safesearch=true", timeout=15)
            if r.status_code == 200: hits = r.json().get("hits", [])
    except Exception as e:
        print(f"⚠️ تعذر جلب Pixabay: {e}", flush=True)
        return None

    urls = []
    for h in hits:
        vids = h.get("videos", {})
        u = next((vids[s]["url"] for s in ["medium", "small", "large", "tiny"] if s in vids and vids[s].get("url")), None)
        if u and u not in urls:
            urls.append(u)
        if len(urls) >= 3:
            break
    if not urls: return None

    scenes = []
    seg_dur = max(3.0, (total_dur / len(urls)) + 0.4)
    for i, u in enumerate(urls):
        raw_clip = os.path.join(WORK_DIR, f"clip_{i}.mp4")
        scene_out = os.path.join(WORK_DIR, f"scene_{i}.mp4")
        try:
            print(f"⬇️ تحميل المشهد {i+1}/{len(urls)}...", flush=True)
            with requests.get(u, stream=True, timeout=25) as r:
                r.raise_for_status()
                with open(raw_clip, "wb") as f:
                    for chunk in r.iter_content(8192):
                        f.write(chunk)
            subprocess.run([
                "ffmpeg", "-y", "-stream_loop", "-1", "-i", raw_clip,
                "-t", f"{seg_dur:.2f}",
                "-vf", f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps=30",
                "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "24",
                "-pix_fmt", "yuv420p", scene_out
            ], check=True)
            scenes.append(scene_out)
        except Exception as e:
            print(f"⚠️ تخطي المشهد {i+1}: {e}", flush=True)

    if not scenes: return None
    if len(scenes) == 1: return scenes[0]

    concat_txt = os.path.join(WORK_DIR, "concat.txt")
    merged = os.path.join(WORK_DIR, "bg_merged.mp4")
    with open(concat_txt, "w", encoding="utf-8") as f:
        for s in scenes:
            f.write(f"file '{s}'\n")
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", concat_txt, "-c", "copy", merged], check=True)
    return merged

def ensure_bgm():
    bgm_lib = os.path.join(WORK_DIR, "bgm_lib")
    os.makedirs(bgm_lib, exist_ok=True)
    old_bgm = os.path.join(WORK_DIR, "bgm.wav")
    if os.path.exists(old_bgm):
        try: os.remove(old_bgm)
        except Exception: pass

    tracks = [8, 4, 2, 1, 12]
    for num in tracks:
        mp3_path = os.path.join(bgm_lib, f"track_{num}.mp3")
        if os.path.exists(mp3_path) and os.path.getsize(mp3_path) > 50000:
            return mp3_path
        url = f"https://www.soundhelix.com/examples/mp3/SoundHelix-Song-{num}.mp3"
        try:
            print(f"🎵 جاري تحميل موسيقى آلاتية (Track {num})...", flush=True)
            r = requests.get(url, stream=True, timeout=25)
            if r.status_code == 200:
                with open(mp3_path, "wb") as f:
                    for chunk in r.iter_content(16384):
                        f.write(chunk)
                if os.path.getsize(mp3_path) > 50000:
                    return mp3_path
        except Exception as e:
            print(f"⚠️ تعذر تحميل Track {num}: {e}", flush=True)

    wav_path = os.path.join(WORK_DIR, "bgm_cinematic.wav")
    if os.path.exists(wav_path) and os.path.getsize(wav_path) > 100000:
        return wav_path
    print("🎵 جاري توليد موسيقى هادئة محلياً...", flush=True)
    sr, dur = 22050, 60
    chords = [
        (110.0, 261.63, 329.63, 440.0),
        (87.31, 220.0, 261.63, 349.23),
        (130.81, 329.63, 392.0, 523.25),
        (98.0, 246.94, 293.66, 392.0),
    ]
    seg = 4.0
    with wave.open(wav_path, "w") as wf:
        wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(sr)
        buf = bytearray()
        for i in range(sr * dur):
            t = i / sr
            c_idx = int(t / seg) % len(chords)
            lt = t % seg
            env = min(1.0, lt / 0.8) * min(1.0, (seg - lt) / 0.8)
            c = chords[c_idx]
            val = (0.22 * math.sin(2*math.pi*c[0]*t) +
                   0.16 * math.sin(2*math.pi*c[1]*t) +
                   0.14 * math.sin(2*math.pi*c[2]*t) +
                   0.10 * math.sin(2*math.pi*c[3]*t)) * env * 0.55
            pad = int(val * 32767)
            buf += struct.pack("<hh", pad, pad)
        wf.writeframes(buf)
    return wav_path

def render_video(bg_path, voice_path, total_dur):
    ts = time.strftime("%Y%m%d_%H%M%S")
    out_path = os.path.join(OUTPUT_DIR, f"short_{ts}.mp4")
    ass_path = os.path.join(WORK_DIR, "subs.ass")
    build_ass(ass_path)
    bgm_path = ensure_bgm()

    print("🎬 جاري تركيب الفيديو النهائي...", flush=True)
    vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps=30,subtitles=subs.ass:fontsdir=fonts"
    fade_out = max(0.0, total_dur - 1.5)

    if bg_path:
        cmd = [
            "ffmpeg", "-y", "-i", bg_path, "-i", voice_path, "-i", bgm_path,
            "-filter_complex",
            f"[0:v]{vf}[vout];[2:a]atrim=0:{total_dur:.2f},asetpts=PTS-STARTPTS,volume=0.17,lowpass=f=3200,afade=t=in:st=0:d=1.2,afade=t=out:st={fade_out:.2f}:d=1.5[bgm];[1:a][bgm]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]",
            "-map", "[vout]", "-map", "[aout]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
            "-threads", "4", "-shortest", out_path
        ]
    else:
        cmd = [
            "ffmpeg", "-y", "-f", "lavfi", "-i", f"color=c=0x0f172a:s={W}x{H}:r=30:d={total_dur:.2f}",
            "-i", voice_path, "-i", bgm_path,
            "-filter_complex",
            f"[0:v]{vf}[vout];[2:a]atrim=0:{total_dur:.2f},asetpts=PTS-STARTPTS,volume=0.17,lowpass=f=3200,afade=t=in:st=0:d=1.2,afade=t=out:st={fade_out:.2f}:d=1.5[bgm];[1:a][bgm]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]",
            "-map", "[vout]", "-map", "[aout]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
            "-threads", "4", "-shortest", out_path
        ]
    subprocess.run(cmd, check=True, cwd=WORK_DIR)
    print(f"✅ تم حفظ الفيديو في: {out_path}", flush=True)
    return out_path

if __name__ == "__main__":
    t0 = time.time()
    ensure_fonts()
    data = generate_data(TOPIC)
    script = data.get("script", "")
    keywords = data.get("keywords", ["ocean", "mystery", "storm"])
    print("\n--- الموضوع ---\n" + data.get("topic", TOPIC), flush=True)
    print("--- العنوان ---\n" + data.get("title", ""), flush=True)
    print("--- نص الفيديو ---\n" + script + "\n------------------\n", flush=True)

    with open(os.path.join(WORK_DIR, "last_meta.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    voice_path = generate_voice(script)
    dur = get_audio_duration(voice_path)
    print(f"⏱️ مدة الصوت بعد الإبطاء: {dur:.1f} ثانية", flush=True)
    bg_path = fetch_scenes(keywords, dur)
    render_video(bg_path, voice_path, dur)
    print(f"⏱️ اكتمل كل شيء في {int(time.time()-t0)} ثانية.", flush=True)
