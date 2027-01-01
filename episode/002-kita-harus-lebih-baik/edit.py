"""Editing akhir: naik skala ke 1080x1920, color grading, subtitle, judul, transisi, lalu gabung dengan audio.

Pakai:  python edit.py <kerja> <folder-frame> <keluaran.mp4>
"""
import json, re, subprocess, sys
import bpy  # noqa: F401  (dibutuhkan modul gerak)
from gerak import babak
from naskah import TEKS_JUDUL, TEKS_PENUTUP, DURASI, FPS

WARNA = {"boby": "&H4FB8FF&", "pandu": "&HC8D77A&"}  # BGR
def jam(t): t = max(0, t); return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"

def potong(teks, maks=46):
    """Kartu subtitle: pisah per kalimat, lalu per koma, lalu dibagi rata di batas kata."""
    kartu = []
    for kal in re.findall(r".+?(?:\.\.\.|[.?!])(?:\s|$)", teks):
        kal = kal.strip()
        if kartu and len(kartu[-1]) < 11 and len(kartu[-1] + kal) < maks: kartu[-1] += " " + kal; continue
        bagian = [kal]
        if len(kal) > maks:
            bagian = []
            for k in re.split(r"(?<=,)\s", kal):
                if bagian and (len(bagian[-1]) < 9 or len(bagian[-1]) + len(k) < maks): bagian[-1] += " " + k
                else: bagian.append(k)
        for k in bagian:
            if len(k) <= maks + 4: kartu.append(k); continue
            w = k.split(); i = min(range(1, len(w)), key=lambda i: abs(len(" ".join(w[:i])) - len(k) / 2)); kartu += [" ".join(w[:i]), " ".join(w[i:])]
    return kartu
def dua_baris(s, maks=25):
    if len(s) <= maks: return s
    k = s.split(); i = min(range(1, len(k)), key=lambda i: abs(len(" ".join(k[:i])) - len(" ".join(k[i:]))) - 9 * (k[i - 1][-1] in ",.!?")); return " ".join(k[:i]) + r"\N" + " ".join(k[i:])

def waktu_kartu(b, kartu):
    """Batas kartu dihitung dari waktu fonem, bukan dibagi rata."""
    f = b["fonem"]; h = [len([c for c in k if c.isalpha()]) + 9 * sum(k.count(a) for a in ("2026", "2027")) for k in kartu]; tot, n, batas = sum(h), 0, [0.]
    for x in h[:-1]: n += x; batas.append(f[min(len(f) - 1, round(n / tot * len(f)))][1])
    return batas + [b["durasi"]]

def ass(J, path):
    K = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1080", "PlayResY: 1920", "WrapStyle: 2", "ScaledBorderAndShadow: yes", "", "[V4+ Styles]",
         "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
         "Style: Sub,Montserrat SemiBold,58,&H00FFFFFF,&H00FFFFFF,&H30120C08,&H90000000,0,0,0,0,100,100,0,0,1,4.5,2,2,70,70,330,1", "Style: Angka,Montserrat ExtraBold,270,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,6,0,1,0,5,5,40,40,0,1",
         "Style: Judul,Montserrat SemiBold,62,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,7,0,1,0,4,5,40,40,0,1", "Style: Tutup,Montserrat Bold,70,&H00FFFFFF,&H00FFFFFF,&H50120C08,&H90000000,0,0,0,0,100,100,1,0,1,3,4,5,60,60,0,1",
         "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
    def ev(a, z, st, s): K.append(f"Dialogue: 0,{jam(a)},{jam(z)},{st},,0,0,0,,{s}")
    ev(.25, 2.45, "Angka", r"{\pos(540,560)\fad(450,350)\blur1\fscx92\fscy92\t(0,2200,\fscx100\fscy100)}" + TEKS_JUDUL[0]); ev(.55, 2.45, "Judul", r"{\pos(540,735)\fad(450,350)\fsp14\t(0,1900,\fsp7)}" + TEKS_JUDUL[1])
    for i, b in enumerate(J):
        kartu = potong(b["teks"]); w = waktu_kartu(b, kartu); berikut = J[i + 1]["mulai"] if i + 1 < len(J) else 99
        for j, k in enumerate(kartu):
            a = b["mulai"] + w[j] - (.05 if j == 0 else 0); z = b["mulai"] + w[j + 1] if j + 1 < len(kartu) else min(b["selesai"] + .30, berikut - .08)
            ev(a, z, "Sub", r"{\fad(%d,%d)}{\fs38\b1\c%s}%s\N{\r}" % (90 if j == 0 else 0, 90 if j + 1 == len(kartu) else 0, WARNA[b["siapa"]], b["siapa"].capitalize()) + dua_baris(k))
    ev(84.95, 89.75, "Tutup", r"{\pos(540,400)\fad(600,500)}" + TEKS_PENUTUP[0]); ev(86.0, 89.75, "Tutup", r"{\pos(540,560)\fad(600,500)\fs58}" + dua_baris(TEKS_PENUTUP[1], 24))
    open(path, "w").write("\n".join(K) + "\n")

def main(kerja, frame, keluar):
    J = json.load(open(kerja + "/jadwal.json")); ass(J, kerja + "/teks.ass"); _, D, Bd, Jl = babak(J)
    g = ("[0:v]scale=1080:1920:flags=lanczos,unsharp=5:5:0.55:5:5:0,format=gbrp,split[a][b];"
         "[b]curves=all='0/0 0.72/0 1/0.85',scale=270:480,gblur=sigma=9,scale=1080:1920:flags=bicubic[bl];[a][bl]blend=all_mode=screen:all_opacity=0.55,"
         "curves=r='0/0.012 0.25/0.245 0.5/0.525 0.75/0.79 1/1':g='0/0.008 0.25/0.24 0.5/0.505 0.75/0.765 1/0.99':b='0/0.030 0.25/0.255 0.5/0.49 0.75/0.73 1/0.955',"
         "eq=contrast=1.04:saturation=1.08:gamma=1.20,vignette=angle=PI/9,noise=alls=3:allf=t,format=yuv420p,"
         "fade=t=in:st=0:d=0.6,fade=t=out:st=89.35:d=0.62," + f"ass={kerja}/teks.ass[v]")
    # celup gelap memakai fade berpasangan agar cepat
    f = "".join(f"fade=t=out:st={t - .17:.3f}:d=0.17:enable='between(t,{t - .17:.3f},{t - .001:.3f})',fade=t=in:st={t:.3f}:d=0.23:enable='between(t,{t:.3f},{t + .23:.3f})'," for t in (round(D * FPS + .5) / FPS, round(Bd * FPS + .5) / FPS, round(Jl * FPS + .5) / FPS))
    g = g.replace("fade=t=in:st=0:d=0.6,", "fade=t=in:st=0:d=0.6:enable='lt(t,0.7)'," + f)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-stats", "-framerate", str(FPS), "-i", frame + "/%05d.png", "-i", kerja + "/mix.wav", "-filter_complex", g, "-map", "[v]", "-map", "1:a", "-frames:v", str(int(DURASI * FPS)), "-t", str(DURASI), "-r", str(FPS),
                    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-profile:v", "high", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", keluar], check=True)

if __name__ == "__main__": main(*sys.argv[1:4])
