"""Solver pose: parameter per frame -> rotasi tulang (FK punggung/kepala/jari, IK dua ruas lengan dan kaki)."""
import numpy as np, bpy  # bpy harus dimuat sebelum mathutils
from mathutils import Matrix
from karakter import BAHU, SIKU, TANGAN, DIR_LENGAN, TANGAN_M, LENGAN, LENGAN_BAWAH, JARI

A = lambda *a: np.array(a, float)
def nrm(v): return v / (np.linalg.norm(v) + 1e-9)
def rot(ax, deg):
    a = np.radians(deg); x, y, z = nrm(np.asarray(ax, float)); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])
RX, RY, RZ = (lambda d: rot((1, 0, 0), d)), (lambda d: rot((0, 1, 0), d)), (lambda d: rot((0, 0, 1), d))
def euler(pitch, yaw, roll):
    """pitch + = menunduk ke depan, yaw + = menoleh ke kiri badan (+X), roll + = miring ke kiri badan."""
    return RZ(yaw) @ RX(pitch) @ RY(roll)
def basis(f, n):
    f = nrm(f); n = nrm(n - (n @ f) * f); return np.stack([f, n, np.cross(f, n)], 1)

class Pemain:
    def __init__(self, k):
        self.k, self.rig, self.s = k, k["rig"], k["skala"]; T = k["tulang"]
        self.urut = [b.name for b in self.rig.data.bones]
        self.induk = {n: T[n][0] for n in T}; self.h = {n: A(*T[n][1]) for n in T}
        self.R = {b.name: np.array(b.matrix_local.to_3x3()) for b in self.rig.data.bones}

    def ke_dunia(self, p): return self.pos + RZ(self.yaw) @ (p * self.s)
    def ke_lokal(self, w): return RZ(-self.yaw) @ (np.asarray(w, float) - self.pos) / self.s
    def titik(self, tulang, p):
        """Titik pose-istirahat p yang menempel pada tulang -> posisi dunia."""
        return self.ke_dunia(self.P[tulang] + self.D[tulang] @ (np.asarray(p, float) - self.h[tulang]))

    def _fk(self, n, Q):
        i = self.induk[n]; self.Q[n] = Q
        if i is None: self.D[n] = Q; self.P[n] = self.h[n] + self.geser
        else: self.D[n] = self.D[i] @ Q; self.P[n] = self.P[i] + self.D[i] @ (self.h[n] - self.h[i])

    def badan(self, q):
        """Pinggul sampai kepala; dipanggil lebih dulu agar arah pandang bisa dihitung."""
        self.pos, self.yaw = A(*q["pos"]), q["yaw"]; self.geser = A(*q["geser"]); self.D, self.P, self.Q = {}, {}, {}
        self._fk("pinggul", euler(*q["pinggul"])); p, y, r = q["punggung"]
        self._fk("perut", euler(p * .5, y * .45, r * .5)); self._fk("dada", euler(p * .5, y * .55, r * .5) @ RX(q.get("napas", 0)))

    def sudut_ke(self, w):
        """Yaw/pitch kepala (relatif dada) untuk memandang titik dunia w."""
        d = self.D["dada"].T @ (self.ke_lokal(w) - (self.P["dada"] + self.D["dada"] @ (A(0, -.03, 1.575) - self.h["dada"])))
        return np.degrees(np.arctan2(d[0], -d[1])), -np.degrees(np.arctan2(d[2], np.hypot(d[0], d[1])))

    def kepala(self, q):
        p, y, r = q["kepala"]; self._fk("leher", euler(p * .4, y * .4, r * .4)); self._fk("kepala", euler(p * .6, y * .6, r * .6))
        gy, gp = q["mata"]; bl, pic = q["kedip"], q.get("picing", 0)
        for s in "LR":
            self._fk("mata" + s, RZ(gy) @ RX(gp)); naik = np.clip(gp, -14, 18) * .75
            a = naik * (1 - bl) + 41 * bl + pic * 5 * (1 - bl) - 6 * q.get("belalak", 0) * (1 - bl)
            b = naik * .35 * (1 - bl) - 13 * bl - pic * 7 * (1 - bl)
            self._fk("kelopakatas" + s, RX(a)); self._fk("kelopakbawah" + s, RX(b))

    def lengan(self, s, t, bahu=0):
        """t: pos (lokal), F arah jari, N punggung tangan, kutub arah siku, tekuk jari."""
        m = 1 if s == "L" else -1; M = np.diag([m, 1, 1.]); angkat = np.clip((t["pos"][2] - 1.22) * 55, 0, 22) + bahu
        self._fk("selangka" + s, RY(-m * angkat)); u = M @ DIR_LENGAN; b = self.P["selangka" + s] + self.D["selangka" + s] @ (M @ BAHU - self.h["selangka" + s])
        d = t["pos"] - b; L = np.clip(np.linalg.norm(d), .12, (LENGAN + LENGAN_BAWAH) * .9985); d = nrm(d)
        ca = (LENGAN**2 + L**2 - LENGAN_BAWAH**2) / (2 * LENGAN * L); k = t["kutub"] - (t["kutub"] @ d) * d; k = nrm(k)
        U = d * ca + k * np.sqrt(max(0, 1 - ca**2)); F = nrm(b + d * L - (b + U * LENGAN))
        lentur = lambda a, c: nrm(c - (c @ a) * a)
        B0 = basis(u, A(0, -1, 0)); fu = lentur(U, F + 1e-4 * A(0, -1, 0)); ff = lentur(F, d + 1e-6 - U * 1.0) if L > .5 else lentur(F, F * 0 - U)
        ff = nrm(np.cross(np.cross(U, fu), F)); DU = basis(U, fu) @ B0.T; DF = basis(F, ff) @ B0.T
        d0, n0 = M @ TANGAN_M[:, 0], M @ TANGAN_M[:, 2]; DH = basis(t["F"], t["N"]) @ basis(d0, n0).T
        # bagi puntiran telapak ke lengan bawah
        q = DF.T @ DH; a = np.array([q[2, 1] - q[1, 2], q[0, 2] - q[2, 0], q[1, 0] - q[0, 1]]) @ u; tw = 2 * np.degrees(np.arctan2(a / 2, 1 + np.trace(q) * .5 - .5 + 1e-6)); tw = (tw + 180) % 360 - 180
        DF = DF @ rot(u, tw * .55); DU = DU @ rot(u, np.clip(tw * .12, -15, 15)); S = self.D["selangka" + s]
        self._fk("lengan" + s, S.T @ DU); self._fk("hasta" + s, DU.T @ DF); self._fk("tangan" + s, DF.T @ DH)
        ax = np.cross(d0, -n0)
        for i, n in enumerate(JARI):
            c = t["jari"][i]
            for j in (1, 2, 3):
                if n == "jempol": Q = rot(ax, c * 16 * (j < 3)) @ rot(n0 * m, -c * (26 if j == 1 else 34))
                else: Q = rot(ax, c * (62, 78, 48)[j - 1]) @ (rot(n0 * m, (1.5 - (i - 1)) * 5 * t.get("renggang", .5) * (1 - c)) if j == 1 else np.eye(3))
                self._fk(f"{n}{j}{s}", Q)

    def kaki(self, s, t):
        """t: bola (posisi pangkal jari, lokal), pitch kaki (+ = tumit terangkat), yaw."""
        m = 1 if s == "L" else -1; paha, betis, kk = "paha" + s, "betis" + s, "kaki" + s
        y, p = t["yaw"], t["pitch"]; DK = RZ(y) @ RX(p); an, bl = A(.095 * m, 0, .09), A(.095 * m, -.12, .03); tum = A(.095 * m, .045, .0)
        datar = t["bola"]; an0 = datar + RZ(y) @ (an - bl)
        ank = datar + DK @ (an - bl) if p >= 0 else an0 + RZ(y) @ (tum - an) + DK @ (an - tum)
        self._fk(paha, np.eye(3)); b = self.P[paha]; l1, l2 = .40, .39; d = ank - b; L = np.clip(np.linalg.norm(d), .15, (l1 + l2) * .9995); d = nrm(d)
        ca = (l1**2 + L**2 - l2**2) / (2 * l1 * L); k = t.get("kutub", RZ(y * .6) @ A(0, -1, 0)); k = nrm(k - (k @ d) * d)
        U = d * ca + k * np.sqrt(max(0, 1 - ca**2)); F = nrm(b + d * L - b - U * l1); sb = nrm(np.cross(U, -k) + 1e-9); s0 = np.cross(A(0, 0, -1), A(0, 1, 0))
        f = lambda X: np.stack([X, np.cross(sb, X), sb], 1) @ np.stack([A(0, 0, -1), np.cross(s0, A(0, 0, -1)), s0], 1).T
        DU, DF = f(U), f(F); I = self.D["pinggul"]; self._fk(paha, I.T @ DU); self._fk(betis, DU.T @ DF); self._fk(kk, DF.T @ DK)
        self._fk("ujungkaki" + s, RX(-max(0, p) * .85))

    def tulis(self, wajah):
        self.rig.location = self.pos; self.rig.rotation_euler = (0, 0, np.radians(self.yaw)); pb = self.rig.pose.bones
        for n in self.urut:
            R = self.R[n]; pb[n].rotation_quaternion = Matrix((R.T @ self.Q[n] @ R).tolist()).to_quaternion()
        pb["pinggul"].location = self.R["pinggul"].T @ self.geser
        for kb in self.k["kunci"]:
            for b in kb:
                if b.name != "Dasar": b.value = float(wajah.get(b.name, 0))
