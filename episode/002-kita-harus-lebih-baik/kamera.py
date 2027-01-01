"""Daftar shot. Tiap shot dirancang untuk bingkai tegak 9:16."""
import numpy as np
from gerak import A, dari_bangku, ss, mix
from naskah import DURASI

class Shot:
    def __init__(s, t, nama, pos, sasar, lensa=50, f=4., waktu=(0, 0), ruang="dunia", fokus=None, kuat=1., sisi=1, goyang=1., mulus=False):
        s.t, s.nama, s.pos, s.sasar, s.lensa, s.f, s.waktu, s.ruang, s.fokus, s.kuat, s.sisi, s.goyang, s.mulus = t, nama, pos, sasar, lensa, f, waktu, ruang, fokus, kuat, sisi, goyang, mulus

def daftar(F):
    m, e, D, Bd, J = F.m, F.e, F.B_DUDUK, F.B_BERDIRI, F.B_JALAN; b, p = "boby", "pandu"; S = Shot
    return [
        # SCENE 1
        S(0, "wide establishing", ((-.75, -8.6, 2.7), (-.55, -6.7, 1.75)), ((0, 3, 1.75), (0, 2.0, 1.35)), 33, 8, (0, 0), fokus=(0, 1.0, 1.2), kuat=.5, mulus=True),
        S(m[0] - .62, "tracking Boby", ((-1.35, -2.05, 1.42), (-1.25, -1.75, 1.45)), ((0, 0, 1.30), (0, 0, 1.36)), 46, 2.8, (0, 0), ruang=b, fokus=b),
        S(F.sapa - 1.15, "two-shot samping", ((-3.05, -.12, 1.32), (-2.55, 0, 1.38)), ((0, 0, 1.18), (0, 0, 1.28)), 43, 4, (.02, .02)),
        S(m[1] + 1.35, "close-up Pandu (OTS Boby)", ((-.62, 1.16, 1.60), (-.56, 1.10, 1.60)), ((-.04, -.38, 1.50), (-.04, -.38, 1.51)), 52, 2.2, (.02, .02), fokus=p, sisi=-1),
        # SCENE 2
        S(D, "medium two-shot bangku", ((.05, -3.45, 1.15), (.02, -2.85, 1.12)), ((0, 0, .88), (0, 0, .93)), 42, 4, (.06, .08), ruang="bangku"),
        S(m[2] + 2.0, "medium Boby", ((.42, -1.75, 1.24), (.38, -1.62, 1.24)), ((-.36, -.02, 1.10), (-.36, -.02, 1.12)), 50, 2.5, (.08, .09), ruang="bangku", fokus=b),
        S(m[3] - .25, "medium Pandu", ((-.45, -1.75, 1.20), (-.30, -1.42, 1.22)), ((.36, -.02, 1.07), (.36, -.03, 1.18)), 50, 2.5, (.10, .14), ruang="bangku", fokus=p, sisi=-1),
        # SCENE 3
        S(m[4] - .42, "close-up Boby", ((.16, -1.42, 1.18), (.02, -1.22, 1.16)), ((-.37, -.10, 1.16), (-.37, -.12, 1.15)), 58, 2.0, (.20, .22), ruang="bangku", fokus=b),
        S(m[5] - .25, "OTS Boby ke Pandu", ((-.72, -.95, 1.30), (-.70, -.92, 1.30)), ((.34, -.06, 1.16), (.34, -.06, 1.17)), 45, 2.2, (.23, .23), ruang="bangku", fokus=p, sisi=-1),
        S(m[6] - .2, "low angle Boby", ((.10, -1.55, .72), (-.10, -1.22, .88)), ((-.36, -.08, 1.06), (-.37, -.10, 1.10)), 50, 2.2, (.24, .30), ruang="bangku", fokus=b),
        # SCENE 4
        S(m[7] - .45, "side angle bahu", ((1.55, -2.10, 1.28), (1.15, -2.25, 1.24)), ((-.04, -.05, 1.00), (-.04, -.05, 1.04)), 44, 2.8, (.34, .37), ruang="bangku"),
        S(m[7] + 2.35, "close-up Pandu", ((-.22, -1.40, 1.22), (-.12, -1.28, 1.21)), ((.34, -.10, 1.17), (.34, -.12, 1.18)), 56, 2.0, (.37, .39), ruang="bangku", fokus=p, sisi=-1),
        S(m[8] - .25, "OTS Pandu ke Boby", ((.80, -.98, 1.34), (.74, -.95, 1.33)), ((-.34, -.06, 1.13), (-.34, -.06, 1.15)), 46, 2.2, (.41, .44), ruang="bangku", fokus=b),
        # SCENE 5
        S(m[9] - .35, "two-shot", ((-.55, -2.85, 1.02), (-.25, -2.80, 1.06)), ((0, 0, .95), (0, 0, .97)), 45, 3.5, (.46, .48), ruang="bangku"),
        S(m[10] - .2, "low angle Pandu", ((-.05, -1.60, .78), (.02, -1.35, .92)), ((.35, -.05, 1.12), (.35, -.08, 1.14)), 46, 2.4, (.48, .53), ruang="bangku", fokus=p, sisi=-1),
        # SCENE 6
        S(m[11] - .3, "OTS Boby ke Pandu", ((-.74, -.98, 1.26), (-.72, -.96, 1.26)), ((.33, -.06, 1.15), (.33, -.06, 1.15)), 45, 2.2, (.54, .54), ruang="bangku", fokus=p, sisi=-1),
        S(m[12] - .2, "medium Boby", ((.25, -1.90, 1.00), (.02, -1.55, 1.04)), ((-.36, -.05, 1.06), (-.36, -.08, 1.10)), 46, 2.5, (.55, .58), ruang="bangku", fokus=b),
        S(m[12] + 3.75, "close-up Boby", ((-.08, -1.35, 1.10), (-.16, -1.18, 1.14)), ((-.36, -.08, 1.15), (-.36, -.10, 1.17)), 54, 2.0, (.58, .61), ruang="bangku", fokus=b),
        # SCENE 7
        S(m[13] - .35, "two-shot samping", ((-1.45, -2.05, 1.22), (-1.30, -2.10, 1.22)), ((.02, -.05, 1.00), (.02, -.05, 1.02)), 44, 2.8, (.63, .65), ruang="bangku"),
        S(m[14] - .2, "close-up Pandu", ((-.25, -1.62, 1.14), (.02, -1.15, 1.17)), ((.35, -.06, 1.11), (.35, -.10, 1.18)), 52, 2.0, (.65, .70), ruang="bangku", fokus=p, sisi=-1),
        # SCENE 8
        S(Bd, "berdiri (crane)", ((.15, -3.3, .85), (.05, -3.2, 1.35)), ((0, -.1, .90), (0, -.25, 1.18)), 38, 3.5, (.76, .78), ruang="bangku"),
        S(m[15] + 1.75, "medium Boby", ((.52, -1.95, 1.52), (.45, -1.82, 1.52)), ((-.42, -.28, 1.40), (-.42, -.28, 1.42)), 50, 2.4, (.78, .80), ruang="bangku", fokus=b),
        S(m[16] - .15, "medium Pandu", ((-.50, -2.05, 1.50), (-.42, -1.85, 1.50)), ((.42, -.28, 1.42), (.42, -.28, 1.46)), 50, 2.4, (.80, .82), ruang="bangku", fokus=p, sisi=-1),
        S(e[16] - 1.75, "low two-shot tos", ((.05, -3.05, .98), (0, -2.75, 1.05)), ((0, -.25, 1.20), (0, -.28, 1.24)), 39, 3., (.82, .83), ruang="bangku"),
        # SCENE 9
        S(J, "tracking depan", ((.10, 2.75, 1.30), (.05, 2.35, 1.36)), ((0, 0, 1.30), (0, 0, 1.36)), 45, 2.8, (.86, .90), ruang="jalan", kuat=1.1),
        S(m[18] - .2, "tracking Pandu", ((.20, 2.05, 1.46), (.12, 1.75, 1.50)), ((-.20, .05, 1.38), (-.22, .05, 1.43)), 48, 2.2, (.90, .93), ruang="jalan", fokus=p, kuat=1.1),
        S(e[18] - 1.0, "rear cinematic", ((.0, -2.75, 1.15), (.0, -3.9, 1.95)), ((0, 1.2, 1.28), (0, 3.0, 1.75)), 36, 4, (.90, .97), ruang="jalan", kuat=.55, mulus=True),
    ]

def kamera_pada(F, shots, t):
    i = [k for k, s in enumerate(shots) if s.t <= t + 1e-6][-1]; s = shots[i]; akhir = shots[i + 1].t if i + 1 < len(shots) else DURASI
    u = np.clip((t - s.t) / (akhir - s.t), 0, 1); w = ss(-.25, 1.25, u) if not s.mulus else 1 - (1 - u) ** 2.2; w = float((w - ss(-.25, 1.25, 0)) / (1 - 2 * ss(-.25, 1.25, 0))) if not s.mulus else float(w)
    P, Q = mix(A(*s.pos[0]), A(*s.pos[1]), w), mix(A(*s.sasar[0]), A(*s.sasar[1]), w)
    if s.ruang == "bangku": P, Q = dari_bangku(*P), dari_bangku(*Q)
    elif s.ruang == "jalan": o = A(0, F.p["boby"].pos[1], 0); P, Q = P + o, Q + o
    elif s.ruang in F.p: o = F.p[s.ruang].pos * A(1, 1, 0); P, Q = P + o, Q + o
    g = A(np.sin(t * 1.7) + .5 * np.sin(t * 3.1 + 1), np.cos(t * 1.3 + 2), np.sin(t * 2.1 + .5) + .4 * np.sin(t * 4.3)) * .0035 * s.goyang  # handheld halus
    if s.fokus in F.p: fk = F.p[s.fokus].titik("kepala", A(0, -.09, 1.57))
    elif s.fokus is not None: fk = A(*s.fokus)
    else: fk = (F.p["boby"].titik("kepala", A(0, -.05, 1.57)) + F.p["pandu"].titik("kepala", A(0, -.05, 1.57))) / 2
    return dict(shot=i, nama=s.nama, pos=P + g, sasar=Q + g * .6, lensa=s.lensa, f=s.f, fokus=fk, waktu=mix(s.waktu[0], s.waktu[1], u), kuat=s.kuat, sisi=s.sisi)
