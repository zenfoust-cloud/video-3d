"""Merakit adegan dan merender frame dengan Blender Cycles (CPU).

Pakai:  python render.py <kerja> <folder-frame> [--dari 0] [--sampai 2700] [--langkah 1] [--bagian i/n] [--skala 67] [--sampel 4]
Frame yang sudah ada dilewati, jadi render bisa dilanjutkan kapan saja.
"""
import argparse, os, time, math
import numpy as np, bpy, addon_utils
from mathutils import Vector

def adegan(kerja, sampel=4, skala=67, utas=0):
    bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles")
    from karakter import buat_karakter
    from gerak import Film
    from lingkungan import Taman
    from kamera import daftar
    K = {n: buat_karakter(n) for n in ("boby", "pandu")}; F = Film(K, kerja); tm = Taman(); sc = bpy.context.scene; r = sc.render
    r.engine = "CYCLES"; r.resolution_x, r.resolution_y, r.resolution_percentage = 1080, 1920, skala; r.fps = 30; r.use_persistent_data = True; r.image_settings.file_format = "PNG"; r.image_settings.compression = 20
    if utas: r.threads_mode = "FIXED"; r.threads = utas
    c = sc.cycles; sc.world.cycles.sampling_method = "NONE"; c.samples = sampel; c.use_adaptive_sampling = False; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_input_passes = "RGB_ALBEDO_NORMAL"; c.denoising_prefilter = "FAST"; c.denoising_quality = "BALANCED"
    c.max_bounces = 2; c.diffuse_bounces = 1; c.glossy_bounces = 1; c.transmission_bounces = 2; c.transparent_max_bounces = 2; c.use_fast_gi = True; c.fast_gi_method = "REPLACE"; c.ao_bounces_render = 1; sc.world.light_settings.distance = 3.5; sc.world.light_settings.ao_factor = .85
    c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 3; c.sample_clamp_direct = 12; c.use_light_tree = False; c.seed = 1
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = .25
    cam = bpy.data.cameras.new("Kamera"); co = bpy.data.objects.new("Kamera", cam); sc.collection.objects.link(co); sc.camera = co; cam.dof.use_dof = True; cam.sensor_fit = "VERTICAL"; cam.sensor_height = 36; cam.clip_end = 400
    return dict(F=F, taman=tm, shots=daftar(F), cam=cam, co=co, sc=sc)

def siapkan(a, f):
    from kamera import kamera_pada
    F, t = a["F"], f / 30; F.terapkan(f); k = kamera_pada(F, a["shots"], t); P, Q = Vector(k["pos"]), Vector(k["sasar"])
    a["co"].location = P; a["co"].rotation_euler = (P - Q).to_track_quat("Z", "Y").to_euler(); a["cam"].lens = k["lensa"]; maju = (Q - P).normalized()
    a["cam"].dof.focus_distance = max(.3, (Vector(k["fokus"]) - P) @ maju); a["cam"].dof.aperture_fstop = k["f"]
    a["taman"].atur_waktu(k["waktu"], t); a["taman"].lampu_film(k["pos"], k["fokus"], k["waktu"], k["kuat"], k["sisi"]); a["sc"].view_settings.exposure = .25 + float(np.interp(k["waktu"], (0, .55, 1), (.15, .28, .75)))
    return k

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("kerja"); ap.add_argument("keluar")
    for n, d in (("dari", 0), ("sampai", 2700), ("langkah", 1), ("skala", 67), ("sampel", 4), ("utas", 0)): ap.add_argument("--" + n, type=int, default=d)
    ap.add_argument("--bagian", default="0/1"); ap.add_argument("--daftar", default=""); g = ap.parse_args(); os.makedirs(g.keluar, exist_ok=True)
    a = adegan(g.kerja, g.sampel, g.skala, g.utas); i, n = map(int, g.bagian.split("/")); print("adegan siap", flush=True)
    fr = [int(x) for x in g.daftar.split(",")] if g.daftar else list(range(g.dari, g.sampai, g.langkah))[i::n]
    for f in fr:
        out = f"{g.keluar}/{f:05d}.png"
        if os.path.exists(out): continue
        t0 = time.time(); k = siapkan(a, f); t1 = time.time(); a["sc"].render.filepath = out + ".tmp.png"; bpy.ops.render.render(write_still=True); os.replace(out + ".tmp.png", out)
        print(f"FRAME {f} {k['nama']} siap {t1 - t0:.2f} render {time.time() - t1:.1f}", flush=True)
