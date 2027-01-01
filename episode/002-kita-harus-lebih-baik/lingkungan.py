"""Taman kota: jalan setapak, rumput, pohon, bangku, lampu, gedung, langit. atur_waktu(w): 0 = sore, 1 = senja."""
import math
import numpy as np, bpy
from mathutils import Matrix, Vector, Euler
from karakter import material, gabung, helai
from gerak import BANGKU, YAW_BANGKU

def taruh(o): bpy.context.scene.collection.objects.link(o); return o
def mesh(nama, v, f, mat, halus=False):
    m = bpy.data.meshes.new(nama); m.from_pydata([tuple(map(float, a)) for a in v], [], [tuple(map(int, a)) for a in f]); m.update()
    for x in (mat if isinstance(mat, (list, tuple)) else [mat]): m.materials.append(x)
    if halus: m.shade_smooth()
    return m
def kotak(c, s):
    c, s = np.array(c, float), np.array(s, float) / 2; v = [c + s * np.array([x, y, z]) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    return v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
def satukan(L):
    v, f, o = [], [], 0
    for a, b in L: v += list(a); f += [tuple(i + o for i in q) for q in b]; o += len(a)
    return v, f
def lonjak(o, w, seg=2): b = o.modifiers.new("B", "BEVEL"); b.width = w; b.segments = seg; b.limit_method = "ANGLE"

def simpul(m): return m.node_tree.nodes, m.node_tree.links
def ramp(N, L, src, stops):
    r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for x, (p, c) in zip(e, stops): x.position = p; x.color = (*c, 1)
    L.new(src, r.inputs[0]); return r.outputs[0]

class Taman:
    def __init__(self, seed=7):
        self.rng = np.random.default_rng(seed); self.sc = bpy.context.scene; self.emisi = []
        self._tanah(); self._rumput(); self._bangku(); self._lampu(); self._pohon(); self._kota(); self._langit()

    # ---------- tanah ----------
    def _tanah(self):
        m = material("Tanah", kasar=.95, kilau=.1); N, L = simpul(m); g = N.new("ShaderNodeNewGeometry"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = .9; n.inputs["Detail"].default_value = 3
        L.new(g.outputs["Position"], n.inputs["Vector"]); L.new(ramp(N, L, n.outputs["Fac"], [(.3, (.040, .085, .018)), (.7, (.095, .165, .035))]), N["Principled BSDF"].inputs["Base Color"])
        taruh(bpy.data.objects.new("Tanah", mesh("Tanah", [(-90, -60, -.012), (90, -60, -.012), (90, 120, -.012), (-90, 120, -.012)], [(0, 1, 2, 3)], m)))
        m = material("Paving", kasar=.72, kilau=.25); N, L = simpul(m); g = N.new("ShaderNodeNewGeometry"); b = N.new("ShaderNodeTexBrick")
        b.inputs["Scale"].default_value = 2.4; b.inputs["Mortar Size"].default_value = .010; b.inputs["Color1"].default_value = (.40, .30, .235, 1); b.inputs["Color2"].default_value = (.29, .215, .17, 1); b.inputs["Mortar"].default_value = (.12, .10, .08, 1)
        L.new(g.outputs["Position"], b.inputs["Vector"]); L.new(b.outputs["Color"], N["Principled BSDF"].inputs["Base Color"]); u = N.new("ShaderNodeBump"); u.invert = True; u.inputs["Strength"].default_value = .35; u.inputs["Distance"].default_value = .004; L.new(b.outputs["Fac"], u.inputs["Height"]); L.new(u.outputs[0], N["Principled BSDF"].inputs["Normal"])
        taruh(bpy.data.objects.new("Jalan", mesh("Jalan", [(-1.25, -40, 0), (1.25, -40, 0), (1.25, 70, 0), (-1.25, 70, 0), (1.25, -.75, 0), (3.0, -.75, 0), (3.0, 1.95, 0), (1.25, 1.95, 0)], [(0, 1, 2, 3), (4, 5, 6, 7)], m)))
        mt = material("Tepi", (.42, .38, .33), .8, kilau=.2); L_ = [kotak((-1.31, y, .02), (.12, .97, .10)) for y in np.arange(-15, 50, 1.0)] + [kotak((1.31, y, .02), (.12, .97, .10)) for y in np.arange(-15, 50, 1.0) if not -1.2 < y < 2.2]
        o = taruh(bpy.data.objects.new("Tepi", mesh("Tepi", *satukan(L_), mt))); lonjak(o, .015)

    def _rumput(self):
        rng = self.rng; mats = []
        for i, c in enumerate([(.085, .19, .030), (.13, .23, .040), (.19, .25, .055)]):
            m = material(f"Rumput{i}", c, .6, kilau=.25); mats.append(m)
        rumpun = []
        for k in range(5):
            v, f = [], []
            for _ in range(34):
                a, r = rng.uniform(0, 6.28), .13 * math.sqrt(rng.uniform()); p = np.array([r * math.cos(a), r * math.sin(a), -.01]); h = rng.uniform(.05, .125); b = rng.uniform(0, 6.28); d = np.array([math.cos(b), math.sin(b), 0]); w = np.array([-d[1], d[0], 0]) * rng.uniform(.0028, .0048); l = rng.uniform(.2, .9) * h; o = len(v)
                v += [p - w, p + w, p + d * l * .35 + (0, 0, h * .6) + w * .8, p + d * l * .35 + (0, 0, h * .6) - w * .8, p + d * l + (0, 0, h)]; f += [(o, o + 1, o + 2, o + 3), (o + 3, o + 2, o + 4)]
            m = mesh(f"Rumpun{k}", v, f, mats); m.polygons.foreach_set("material_index", np.repeat(rng.integers(0, 3, 34), 2).astype(np.int32)); rumpun.append(m)
        # bunga kecil
        fm = [material("Bunga0", (.85, .80, .70), .6), material("Bunga1", (.85, .45, .08), .6), material("Batang", (.08, .2, .03), .6)]; bunga = []
        for k in range(2):
            v, f, mi = [], [], []
            for j in range(4):
                p = np.array([rng.uniform(-.09, .09), rng.uniform(-.09, .09), rng.uniform(.10, .17)]); o = len(v); v += [(p[0] - .002, p[1], 0), (p[0] + .002, p[1], 0), tuple(p)]; f.append((o, o + 1, o + 2)); mi.append(1)
                for i in range(6):
                    a = i * math.pi / 3; o = len(v); q = lambda r, b, z: (p[0] + r * math.cos(b), p[1] + r * math.sin(b), p[2] + z); v += [tuple(p), q(.012, a - .35, .004), q(.020, a, .002), q(.012, a + .35, .004)]; f.append((o, o + 1, o + 2, o + 3)); mi.append(0)
            m = mesh(f"Bunga{k}", v, f, [fm[k], fm[2]]); m.polygons.foreach_set("material_index", np.array(mi, np.int32)); bunga.append(m)
        # semua rumpun disatukan dalam satu mesh statis agar sinkronisasi tiap frame ringan
        src = []
        for m in rumpun + bunga:
            co = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get("co", co); mi = np.empty(len(m.polygons), np.int32); m.polygons.foreach_get("material_index", mi); src.append((co.reshape(-1, 3), [tuple(p.vertices) for p in m.polygons], mi))
        V_, LV, LT, MI, off, n = [], [], [], [], 0, 0; idx = [(np.array([i for f in s[1] for i in f]), np.array([len(f) for f in s[1]])) for s in src]
        while n < 14000:  # rapat di dekat panggung, makin jarang menjauh
            x = rng.uniform(1.38, 1.38 + 11 * rng.uniform() ** 1.3) * rng.choice([-1, 1], p=[.36, .64]); y = rng.uniform(-9, 24) if rng.uniform() < .45 else rng.normal(.8, 3.2)
            if 1.2 < x < 3.08 and -.82 < y < 2.02: continue
            k = rng.integers(5) if rng.uniform() > .025 else 5 + rng.integers(2); co, _, mi = src[k]; s, a = rng.uniform(.75, 1.45) * (1 + .04 * abs(x)), rng.uniform(0, 6.28); R = np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]])
            V_.append(co @ R * s + (x, y, -.01)); LV.append(idx[k][0] + off); LT.append(idx[k][1]); MI.append(mi if k < 5 else np.where(mi == 1, 5, k - 2)); off += len(co); n += 1
        v, lv, lt, mi = map(np.concatenate, (V_, LV, LT, MI)); m = bpy.data.meshes.new("Rumput"); m.vertices.add(len(v)); m.vertices.foreach_set("co", v.astype(np.float32).ravel()); m.loops.add(len(lv)); m.loops.foreach_set("vertex_index", lv.astype(np.int32)); m.polygons.add(len(lt)); m.polygons.foreach_set("loop_start", np.concatenate([[0], np.cumsum(lt)[:-1]]).astype(np.int32))
        for x in mats + fm: m.materials.append(x)  # 0-2 rumput, 3-4 kelopak, 5 batang
        m.polygons.foreach_set("material_index", mi.astype(np.int32)); m.update(calc_edges=True); m.validate(); taruh(bpy.data.objects.new("Rumput", m))

    # ---------- bangku, lampu ----------
    def _bangku(self):
        kayu = material("Kayu", (.30, .135, .055), .5, bump=(18, .25), kilau=.4); N, L = simpul(kayu); c = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.5, 30, 30); t = N.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = 2.0
        L.new(c.outputs["Object"], mp.inputs[0]); L.new(mp.outputs[0], t.inputs["Vector"]); L.new(ramp(N, L, t.outputs["Fac"], [(.3, (.19, .075, .028)), (.7, (.40, .19, .080))]), N["Principled BSDF"].inputs["Base Color"])
        besi = material("Besi", (.018, .022, .022), .4, kilau=.5); R = [kotak((0, -.17 + i * .105, .435), (1.72, .088, .032)) for i in range(5)]; w = math.radians(14); S = []
        for i in range(4):
            v, f = kotak((0, 0, .09 + i * .108), (1.72, .030, .088)); S.append(([(a[0], .335 + a[1] * math.cos(w) + a[2] * math.sin(w), .47 + a[2] * math.cos(w) - a[1] * math.sin(w)) for a in v], f))
        B = [kotak((x, .05, .405), (.045, .50, .03)) for x in (-.72, .72)] + [kotak((x, y, .20), (.045, .05, .41)) for x in (-.72, .72) for y in (-.16, .27)] + [kotak((x, .05, .66), (.05, .46, .03)) for x in (-.83, .83)] + [kotak((x, -.16, .53), (.045, .035, .25)) for x in (-.83, .83)]
        for x in (-.72, .72): v, f = kotak((0, 0, .24), (.045, .03, .52)); B.append(([(x + a[0], .362 + a[1] + a[2] * math.sin(w), .44 + a[2] * math.cos(w)) for a in v], f))
        M = Matrix.Translation(BANGKU) @ Matrix.Rotation(math.radians(YAW_BANGKU), 4, "Z")
        for n, g, m in (("BangkuKayu", R + S, kayu), ("BangkuBesi", B, besi)): o = taruh(bpy.data.objects.new(n, mesh(n, *satukan(g), m))); o.matrix_world = M; lonjak(o, .007)
        self.besi = besi

    def _lampu(self):
        def putar(prof, n=20): 
            v = [(r * math.cos(a), r * math.sin(a), z) for r, z in prof for a in np.arange(n) * 2 * math.pi / n]; return v, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(prof) - 1) for j in range(n)]
        tiang = mesh("Tiang", *putar([(.13, 0), (.13, .08), (.075, .14), (.06, .5), (.045, .56), (.038, 2.7), (.06, 2.74), (.06, 2.78), (.095, 2.82), (.095, 2.85), (.02, 2.85)]), self.besi, True); tutup = mesh("Tutup", *putar([(.02, 3.20), (.17, 3.18), (.16, 3.22), (.07, 3.30), (.02, 3.36), (.001, 3.38)]), self.besi, True)
        mk = bpy.data.materials.new("KacaLampu"); mk.use_nodes = True; b = mk.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (.9, .85, .75, 1); b.inputs["Emission Color"].default_value = (1, .62, .28, 1); self.kaca = b
        kaca = mesh("Kaca", *putar([(.001, 2.85), (.085, 2.86), (.12, 2.95), (.13, 3.05), (.12, 3.18), (.001, 3.19)]), mk, True); self.lampu = []
        for x, y in ((1.75, 3.1), (-1.75, 5.4), (1.75, 9.6), (-1.75, 12.2), (1.75, 16.5), (-1.75, 19), (-1.75, -2.6), (1.75, -3.8)):
            for m in (tiang, tutup, kaca): o = taruh(bpy.data.objects.new("Lampu", m)); o.location = (x, y, 0)
            if y < 13 and y > -4:
                l = bpy.data.lights.new("CahayaLampu", "POINT"); l.color = (1, .60, .28); l.shadow_soft_size = .12; o = taruh(bpy.data.objects.new("CahayaLampu", l)); o.location = (x - .0, y, 2.72); self.lampu.append((o, l))

    # ---------- pohon ----------
    def _pohon(self):
        rng = self.rng; kulit = material("KulitPohon", (.13, .085, .055), .9, bump=(25, .8), kilau=.1)
        daun = []
        for i, c in enumerate([(.075, .165, .025), (.135, .215, .035), (.24, .22, .040)]):
            m = material(f"Daun{i}", c, .5, kilau=.3); N, L = simpul(m); b = N["Principled BSDF"]; tr = N.new("ShaderNodeBsdfTranslucent"); tr.inputs[0].default_value = (c[0] * 2.4, c[1] * 2.0, c[2] * 1.2, 1); mx = N.new("ShaderNodeMixShader"); mx.inputs[0].default_value = .38; L.new(b.outputs[0], mx.inputs[1]); L.new(tr.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], N["Material Output"].inputs[0]); daun.append(m)
        self.pohon = []
        for k in range(4):
            bagian, ujung = [], []; H = rng.uniform(2.1, 2.6)
            def cabang(p, d, L, r, lv):
                J = [p]; n = 7
                for _ in range(n): d = d + rng.normal(0, .10, 3) + np.array([0, 0, .05 * lv]); d /= np.linalg.norm(d); p = p + d * L / n; J.append(p)
                T = np.linspace(0, 1, n + 1); v, q, uv = helai(J, 1, 1, (1, .1, .05), 9); sk = np.clip(np.minimum(.55 + 2.2 * T, 1) * (1 - T ** 2.6), .03, 1); rr = r * (1 - .45 * T) * (1 + .5 * np.exp(-T * 12) * (lv == 0))
                v = (v.reshape(n + 1, 9, 3) - np.array(J)[:, None]) * (rr / sk)[:, None, None] + np.array(J)[:, None]; bagian.append((v.reshape(-1, 3), q, uv))
                if lv < 2:
                    for i in range(5 if lv == 0 else 4):
                        a = i * 2.4 + rng.uniform(0, .8); u = np.array([math.cos(a), math.sin(a), rng.uniform(.35, .9)]); cabang(J[-1] if lv == 0 else J[rng.integers(4, 8)], u / np.linalg.norm(u), L * rng.uniform(.42, .60) if lv == 0 else L * .7, r * .48, lv + 1)
                else: ujung.extend(J[3:])
                if lv == 1: ujung.append(J[-1])
            cabang(np.zeros(3), np.array([0, 0, 1.]), H, .13, 0); v, f, _ = gabung(bagian); mb = mesh(f"Batang{k}", v, f, kulit, True)
            nd = 5200; U = np.array(ujung)[rng.integers(len(ujung), size=nd)] + np.clip(rng.normal(0, 1, (nd, 3)), -1.7, 1.7) * np.array([.36, .36, .27]); a = rng.normal(size=(nd, 3)) + np.array([0, 0, .0]); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(a, rng.normal(size=(nd, 3))); b /= np.linalg.norm(b, axis=1, keepdims=True); c = np.cross(a, b); s = rng.uniform(.05, .095, (nd, 1))
            V4 = np.stack([U - a * s, U + b * s * .52 + c * s * .15, U + a * s, U - b * s * .52 + c * s * .15], 1).reshape(-1, 3); md = mesh(f"Daun{k}", V4, np.arange(nd * 4).reshape(-1, 4), daun); md.polygons.foreach_set("material_index", rng.choice(3, nd, p=[.5, .36, .14]).astype(np.int32)); self.pohon.append((mb, md))
        tempat = [(4.9, 2.9, 1.15), (5.3, -1.6, 1.05), (3.5, 6.0, 1.1), (-3.2, 3.2, 1.0), (-3.4, 8.4, 1.1), (3.4, 11.5, 1.15), (-3.3, 14.5, 1.1), (3.6, 18, 1.2), (-3.5, 21, 1.15), (3.5, 25, 1.2), (-3.6, 28, 1.2), (-3.4, -4.6, 1.05), (3.6, -7.0, 1.1), (-3.5, -10, 1.1), (3.5, -13, 1.2), (8.5, 5.5, 1.3), (9.5, .5, 1.25), (8.2, -5, 1.25), (12.5, 3.2, 1.4), (13, -3, 1.4), (11.5, 9, 1.4), (7.2, 10, 1.3), (-7.5, 6, 1.3), (-8, 12, 1.3), (-7, -3, 1.2), (7.5, 15, 1.3), (-7.4, 18, 1.3)]
        for x, y, s in tempat:
            i = rng.integers(4); r = rng.uniform(0, 6.28)
            for m in self.pohon[i]: o = taruh(bpy.data.objects.new("Pohon", m)); o.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(r, 4, "Z") @ Matrix.Scale(s, 4)
        # semak pembatas
        for _ in range(95):
            x, y = (rng.uniform(5.5, 7), rng.uniform(-12, 24)) if rng.uniform() < .6 else (rng.uniform(-6.5, -4.6), rng.uniform(-10, 24)); o = taruh(bpy.data.objects.new("Semak", self.pohon[rng.integers(4)][1])); s = rng.uniform(.30, .42); o.matrix_world = Matrix.Translation((x, y, -2.1 * s)) @ Matrix.Rotation(rng.uniform(0, 6.28), 4, "Z") @ Matrix.Diagonal((s, s, s, 1))

    # ---------- kota ----------
    def _kota(self):
        rng = self.rng; self.gedung = []
        for lapis, (r0, r1, n, hz) in enumerate([(48, 60, 46, .42), (72, 95, 60, .68)]):
            m = bpy.data.materials.new(f"Gedung{lapis}"); m.use_nodes = True; N, L = simpul(m); b = N["Principled BSDF"]; b.inputs["Roughness"].default_value = .6; g = N.new("ShaderNodeNewGeometry"); sp = N.new("ShaderNodeSeparateXYZ"); L.new(g.outputs["Position"], sp.inputs[0])
            def M(op, a, c=None):
                q = N.new("ShaderNodeMath"); q.operation = op
                for i, z in enumerate((a, c)):
                    if z is None: continue
                    if isinstance(z, (int, float)): q.inputs[i].default_value = z
                    else: L.new(z, q.inputs[i])
                return q.outputs[0]
            u = M("MULTIPLY", M("ADD", sp.outputs[0], sp.outputs[1]), .85); w = M("MULTIPLY", sp.outputs[2], .80); jend = M("MULTIPLY", M("GREATER_THAN", M("FRACT", u), .38), M("GREATER_THAN", M("FRACT", w), .42))
            cb = N.new("ShaderNodeCombineXYZ"); L.new(M("FLOOR", u), cb.inputs[0]); L.new(M("FLOOR", w), cb.inputs[1]); wn = N.new("ShaderNodeTexWhiteNoise"); L.new(cb.outputs[0], wn.inputs["Vector"]); nyala = M("MULTIPLY", jend, M("GREATER_THAN", wn.outputs["Value"], .66))
            kb = N.new("ShaderNodeMix"); kb.data_type = "RGBA"; kb.inputs[6].default_value = (.34, .29, .27, 1); kb.inputs[7].default_value = (.10, .13, .17, 1); L.new(jend, kb.inputs[0]); L.new(kb.outputs[2], b.inputs["Base Color"]); b.inputs["Emission Color"].default_value = (1, .56, .22, 1)
            ks = M("MULTIPLY", nyala, 1.0); L.new(ks, b.inputs["Emission Strength"]); em = N.new("ShaderNodeEmission"); mx = N.new("ShaderNodeMixShader"); mx.inputs[0].default_value = hz; L.new(b.outputs[0], mx.inputs[1]); L.new(em.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], N["Material Output"].inputs[0]); self.gedung.append((ks.node.inputs[1], em.inputs[0]))
            K = []
            for i in range(n):
                a = math.radians(-35 + 250 * (i + rng.uniform(-.3, .3)) / n); r = rng.uniform(r0, r1); h = rng.uniform(9, 20) * (1 + .9 * lapis) * (1.35 if rng.uniform() < .2 else 1); w = rng.uniform(4, 8) * (1 + .4 * lapis); x, y = r * math.cos(a), r * math.sin(a) + 2; K.append(kotak((x, y, h / 2), (w, rng.uniform(4, 8), h)))
                if rng.uniform() < .5: K.append(kotak((x, y, h + h * .06), (w * .55, w * .5, h * .12)))
                if rng.uniform() < .25: K.append(kotak((x, y, h * 1.2), (.25, .25, h * .25)))
            taruh(bpy.data.objects.new(f"Kota{lapis}", mesh(f"Kota{lapis}", *satukan(K), m)))

    # ---------- langit & cahaya ----------
    def _langit(self):
        w = bpy.data.worlds.new("Langit"); self.sc.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; bg = N["Background"]; c = N.new("ShaderNodeTexCoord"); sp = N.new("ShaderNodeSeparateXYZ"); L.new(c.outputs["Generated"], sp.inputs[0])
        r = N.new("ShaderNodeValToRGB"); self.ramp = r.color_ramp; e = self.ramp.elements; e.new(.1); e.new(.3)
        for x, p in zip(e, (.0, .09, .30, .85)): x.position = p
        L.new(sp.outputs[2], r.inputs[0])
        # awan: peta equirektangular dihitung sekali (jauh lebih murah daripada derau prosedural per sinar)
        H, W = 512, 2048; fy, fx = np.meshgrid(np.fft.fftfreq(H) * H, np.fft.fftfreq(W) * W, indexing="ij"); el = np.linspace(-90, 90, H)[:, None]
        def fbm(pe, ax): k = np.hypot(fx / ax, fy); k[0, 0] = 1e9; z = np.fft.ifft2(np.exp(2j * np.pi * self.rng.uniform(size=(H, W))) * k ** -pe).real; return z / z.std()
        z = fbm(1.75, .55) + .25 * fbm(1.3, .7); a = np.clip((z - .25) / 1.9, 0, 1) ** 1.2 * np.clip((el - 1) / 9, 0, 1) * np.interp(el, [0, 35, 70, 90], [1, 1, .5, 0])
        im = bpy.data.images.new("Awan", W, H, float_buffer=True, is_data=True); im.pixels.foreach_set(np.repeat(a[..., None], 4, 2).astype(np.float32).ravel()); im.pack()
        mp = N.new("ShaderNodeMapping"); mp.vector_type = "POINT"; L.new(c.outputs["Generated"], mp.inputs[0]); self.awan_geser = mp.inputs["Rotation"]; rr = N.new("ShaderNodeTexEnvironment"); rr.image = im; L.new(mp.outputs[0], rr.inputs[0])
        mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; L.new(rr.outputs[0], mx.inputs[0]); L.new(r.outputs[0], mx.inputs[6]); self.awan = mx.inputs[7]
        # cahaya matahari di langit
        dt = N.new("ShaderNodeVectorMath"); dt.operation = "DOT_PRODUCT"; L.new(c.outputs["Generated"], dt.inputs[0]); self.arah = dt.inputs[1]; pw = N.new("ShaderNodeMath"); pw.operation = "POWER"; pw.use_clamp = True; pw.inputs[1].default_value = 26; L.new(dt.outputs["Value"], pw.inputs[0]); ad = N.new("ShaderNodeMix"); ad.data_type = "RGBA"; ad.blend_type = "ADD"; L.new(pw.outputs[0], ad.inputs[0]); L.new(mx.outputs[2], ad.inputs[6]); self.silau = ad.inputs[7]; L.new(ad.outputs[2], bg.inputs[0]); self.bg = bg
        l = bpy.data.lights.new("Matahari", "SUN"); l.angle = math.radians(1.6); self.matahari = l; self.om = taruh(bpy.data.objects.new("Matahari", l))
        # lampu film mengikuti kamera: kunci lembut dan rim
        self.film = []
        for n, u in (("Kunci", 1.5), ("Rim", .8)): l = bpy.data.lights.new(n, "AREA"); l.size = u; o = taruh(bpy.data.objects.new(n, l)); o.visible_camera = False; o.visible_glossy = n == "Kunci"; self.film.append((o, l))

    def atur_waktu(self, w, t=0.):
        """w 0..1: sore keemasan -> jingga -> senja biru."""
        I = lambda *k: np.array([np.interp(w, (0, .55, 1), [q[i] for q in k]) for i in range(len(k[0]))])
        W = [I((1.0, .70, .42), (1.0, .46, .20), (.85, .30, .17)), I((.86, .72, .58), (.88, .46, .33), (.50, .24, .28)), I((.40, .55, .72), (.38, .37, .52), (.13, .15, .31)), I((.16, .32, .58), (.13, .19, .41), (.028, .050, .15))]
        for e, c in zip(self.ramp.elements, W): e.color = (*c, 1)
        self.awan.default_value = (*I((1.0, .84, .68), (1.0, .45, .28), (.42, .19, .24)), 1); self.awan_geser.default_value = (0, 0, t * .0011); self.silau.default_value = (*I((1.6, .95, .42), (1.7, .62, .20), (.50, .15, .05)), 1); self.bg.inputs[1].default_value = float(np.interp(w, (0, .55, 1), (.95, .85, .62)))
        el, az = np.interp(w, (0, .55, 1), (17, 8, 2)), math.radians(66); d = Vector((math.cos(az) * math.cos(math.radians(el)), math.sin(az) * math.cos(math.radians(el)), math.sin(math.radians(el)))); self.arah.default_value = d; self.om.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        self.matahari.energy = float(np.interp(w, (0, .55, .8, 1), (5.2, 3.6, 1.2, .15))); self.matahari.color = I((1, .76, .50), (1, .52, .25), (1, .38, .20)); nyala = float(np.interp(w, (.38, .62, 1), (0, .6, 1)))
        for o, l in self.lampu: l.energy = 75 * nyala; o.hide_render = nyala <= 0
        self.kaca.inputs["Emission Strength"].default_value = .15 + 9 * nyala; self.nyala = nyala
        for s, k in self.gedung: s.default_value = .10 + 1.15 * nyala; k.default_value = (*(I((.88, .68, .52), (.80, .43, .32), (.27, .19, .27)) * (.72 if w < 2 else 1)), 1)

    def lampu_film(self, kamera, fokus, w, kuat=1., sisi=1):
        """Kunci lembut dari samping kamera, rim dari belakang sisi berlawanan."""
        f = Vector(fokus); k = Vector(kamera); d = (k - f); d.z = 0; d.normalize(); s = Vector((-d.y, d.x, 0)) * sisi
        for (o, l), p, e, c in zip(self.film, (f + d * 1.9 + s * 1.5 + Vector((0, 0, .95)), f - d * 1.5 - s * 1.0 + Vector((0, 0, 1.3))), (np.interp(w, (0, .6, 1), (34, 30, 23)) * kuat, np.interp(w, (0, .6, 1), (10, 18, 20)) * kuat), ((1, .84, .68), (1, .66, .40) if w < .7 else (.62, .72, 1))):
            o.location = p; o.rotation_euler = (p - f).to_track_quat("Z", "Y").to_euler(); l.energy = float(e); l.color = c
