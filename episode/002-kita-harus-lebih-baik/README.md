# Episode 2: 2027, Kita Harus Lebih Baik

Film pendek animasi 3D, 90 detik, 1080x1920, 30 fps. Dibuat seluruhnya dengan kode: Blender (modul Python `bpy`, renderer Cycles), suara Supertonic 3, musik dan efek suara hasil sintesis, editing FFmpeg.

| Berkas | Isi |
| --- | --- |
| `naskah.py` | Dialog, kecepatan bicara, jeda, teks judul dan penutup |
| `suara.py` | Suara kedua karakter, jadwal dialog, waktu tiap fonem (`jadwal.json`) |
| `karakter.py` | Model Boby dan Pandu, rig tulang sampai jari, shape key wajah |
| `pose.py` | Solver pose: FK badan, IK lengan dan kaki |
| `gerak.py` | Akting: jalan, duduk, gestur, tatapan, kedip, emosi, lip sync |
| `lingkungan.py` | Taman, kota, langit, cahaya sore sampai senja |
| `kamera.py` | 27 shot untuk bingkai tegak 9:16 |
| `render.py`, `render_semua.sh` | Render frame (bisa dilanjutkan bila terputus) |
| `audio.py` | Musik, ambience, efek suara, mixing |
| `edit.py` | Grading, subtitle, judul, transisi, MP4 akhir |
| `qc.py`, `qc_suara.py` | Pemeriksaan hasil |

## Menjalankan

Perlu Python 3.13, FFmpeg, `espeak-ng`, dan font Montserrat (`apt install espeak-ng fonts-montserrat`).

```bash
python -m venv venv && venv/bin/pip install bpy==5.3.1 numpy scipy scikit-image pillow onnx onnxruntime soundfile sherpa-onnx
# model suara dari rilis tts-models k2-fsa/sherpa-onnx:
#   vits-piper-id_ID-news_tts-medium  dan  sherpa-onnx-supertonic-3-tts-int8-2026-05-11
venv/bin/python suara.py <folder-piper> <folder-supertonic> kerja
venv/bin/python audio.py kerja
./render_semua.sh venv/bin/python kerja frame 4     # beberapa jam di CPU 4 core
venv/bin/python edit.py kerja frame ../../out/002-kita-harus-lebih-baik.mp4
venv/bin/python qc.py ../../out/002-kita-harus-lebih-baik.mp4
```

Frame dirender pada 67% (720p) lalu dinaikkan ke 1080x1920; teks dan subtitle digambar langsung di 1080x1920. Dengan mesin lebih kuat, tambahkan `--skala 100 --sampel 16` pada `render.py`.

## Memakai suara manusia

Taruh rekaman `00.wav` sampai `18.wav` (urutan sesuai `naskah.py`) di `kerja/rekaman/`, lalu ulangi dari `suara.py`. Jadwal, lip sync, gerak, dan kamera menyesuaikan sendiri.
