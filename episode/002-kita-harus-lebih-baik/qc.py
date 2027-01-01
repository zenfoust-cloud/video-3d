"""Pemeriksaan MP4 akhir: python qc.py <video.mp4>"""
import json, re, subprocess, sys
v = sys.argv[1]; J = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", v], capture_output=True, text=True).stdout)
V = next(s for s in J["streams"] if s["codec_type"] == "video"); A = next(s for s in J["streams"] if s["codec_type"] == "audio")
log = subprocess.run(["ffmpeg", "-hide_banner", "-i", v, "-vf", "scale=270:-1,freezedetect=n=0.0003:d=0.3,blackdetect=d=0.3:pix_th=0.05", "-af", "ebur128=peak=true,silencedetect=n=-55dB:d=1", "-f", "null", "-"], capture_output=True, text=True).stderr
lufs = re.findall(r"I:\s+(-[\d.]+) LUFS", log)[-1]
for n, nilai, ok in (("codec", V["codec_name"], V["codec_name"] == "h264"), ("ukuran", f'{V["width"]}x{V["height"]}', (V["width"], V["height"]) == (1080, 1920)), ("fps", V["avg_frame_rate"], V["avg_frame_rate"] == "30/1"),
                     ("jumlah frame", V["nb_read_frames"], V["nb_read_frames"] == "2700"), ("durasi video", V["duration"], abs(float(V["duration"]) - 90) < .001), ("durasi audio", A["duration"], abs(float(A["duration"]) - 90) < .05),
                     ("durasi berkas", J["format"]["duration"], abs(float(J["format"]["duration"]) - 90) < .05), ("loudness", lufs + " LUFS", -17 < float(lufs) < -12), ("gambar beku", str(len(re.findall("freeze_start", log))), "freeze_start" not in log),
                     ("layar hitam >0,3 dtk", str(re.findall(r"black_start:\S+ black_end:\S+", log)), True), ("error dekode", "tidak ada", "rror" not in log)): print("OK   " if ok else "GAGAL", n, nilai)
print("ukuran berkas", round(int(J["format"]["size"]) / 1e6, 1), "MB")
