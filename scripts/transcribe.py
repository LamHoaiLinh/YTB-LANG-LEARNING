import json,sys,tempfile,pathlib
from faster_whisper import WhisperModel
import yt_dlp
with tempfile.TemporaryDirectory() as root:
    with yt_dlp.YoutubeDL({"format":"bestaudio/best","noplaylist":True,"quiet":True,"outtmpl":root+"/input.%(ext)s","socket_timeout":25}) as client:
        info=client.extract_info("https://www.youtube.com/watch?v="+sys.argv[1])
        path=client.prepare_filename(info)
    model=WhisperModel("base",device="cpu",compute_type="int8")
    lines,meta=model.transcribe(path,vad_filter=True)
    segments=[dict(startMs=round(s.start*1000),endMs=round(s.end*1000),text=s.text.strip()) for s in lines if s.text.strip() and round(s.end*1000)>round(s.start*1000)]
    print(json.dumps(dict(title=info.get("title") or sys.argv[1],language=meta.language,segments=segments)))
