import "@fontsource/fredoka/latin-700.css";
import "./DeretAngka.css";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  Composition,
  Easing,
  Html5Audio,
  OffthreadVideo,
  Sequence,
  getStaticFiles,
  interpolate,
  random,
  spring,
  staticFile,
  useCurrentFrame,
  useDelayRender,
  useVideoConfig,
} from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/* ------------------------------------------------------------------ */
/* Isi soal dan jadwal (dalam frame, 30 fps)                            */
/* ------------------------------------------------------------------ */

const FPS = 30;
const DERET = [2, 6, 12, 20, 30]; // angka terakhir adalah jawaban
const SELISIH = DERET.slice(1).map((angka, i) => angka - DERET[i]);

const SOAL = 90; // akhir pembuka (3 detik)
const HITUNG = 120; // hitung mundur 5 detik
const JAWAB = HITUNG + 5 * FPS; // 270
const PENUTUP = 360; // penutup 3 detik
const TOTAL = 450;

const waktuBalik = (i: number) => (i < 4 ? SOAL + 2 + i * 6 : JAWAB);
const waktuSelisih = (i: number) => JAWAB + 24 + i * 10;

/* Klip karakter. Kalau berkasnya tidak ada, animasi teks yang tampil. */
const cariKlip = (nama: string) =>
  getStaticFiles().find((berkas) =>
    ["mp4", "webm", "mov"].some((ext) => berkas.name === `lala/${nama}.${ext}`),
  )?.name;

/** Ubah ke false bila klip pembuka sudah memuat teks hook sendiri. */
const HOOK_DI_ATAS_KLIP = true;

const WARNA = {
  latar: "#ffbf33",
  biru: "#2450d8",
  biruMuda: "#5d86f5",
  merah: "#ee4128",
  merahMuda: "#ff7a5c",
  krem: "#fff6e3",
  navy: "#14235c",
};

const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

const halus = (frame: number, input: number[], output: number[]) =>
  interpolate(frame, input, output, {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });

/* ------------------------------------------------------------------ */
/* Angka 3D: garis bentuk Fredoka Bold (lisensi SIL OFL 1.1),           */
/* [lebar, path] dalam satuan 1000 per em, sumbu y ke atas.             */
/* ------------------------------------------------------------------ */

const GLIF: Record<string, [number, string]> = {
  "0": [565, "M286 -22Q216 -22 168 2Q119 27 89 67Q59 107 42 155Q26 203 20 252Q14 300 14 340Q14 376 20 423Q26 470 42 518Q57 567 87 608Q117 650 166 676Q214 701 284 701Q352 701 400 676Q447 651 476 610Q506 570 522 522Q539 473 545 425Q551 377 551 339Q551 299 544 250Q538 202 522 154Q505 106 476 66Q446 26 400 2Q353 -22 286 -22ZM282 162Q308 162 324 174Q340 187 349 207Q358 227 362 250Q366 274 367 296Q368 319 368 335V340Q368 398 358 438Q349 477 330 498Q312 518 283 518Q253 518 234 498Q215 478 206 438Q197 398 197 339Q197 282 206 242Q216 203 235 182Q254 162 282 162Z"],
  "1": [379, "M259 -11Q209 -11 189 9Q169 29 169 80V601Q169 651 189 671Q209 691 260 691Q310 691 330 670Q350 650 350 599V79Q350 29 330 9Q310 -11 259 -11ZM159 409Q125 379 98 380Q70 381 38 415Q5 450 7 481Q9 512 49 547L176 661Q209 691 238 688Q266 686 297 652Q329 618 326 588Q324 557 284 521Z"],
  "2": [566, "M105 -11Q68 -11 41 17Q14 45 14 82Q14 101 18 118Q23 135 31 150Q39 166 50 179Q76 212 114 239Q152 266 193 290Q234 314 270 338Q306 362 328 390Q351 418 351 452Q351 462 346 478Q342 493 326 506Q310 518 275 518Q254 518 239 512Q224 507 215 496Q206 486 202 470Q197 455 197 435Q197 414 193 394Q189 375 170 362Q151 350 105 350Q60 350 41 364Q22 377 18 398Q14 420 14 442Q14 488 32 534Q49 580 83 618Q117 655 165 678Q213 701 274 701Q347 701 406 666Q465 630 500 570Q535 511 535 437Q535 388 519 348Q503 308 478 276Q452 245 423 222Q394 200 367 186Q340 171 322 164Q304 157 300 157L310 173H468Q491 173 512 169Q533 165 546 146Q559 126 559 80Q559 36 546 16Q532 -3 510 -7Q489 -11 466 -11Z"],
  "3": [565, "M281 -21Q227 -21 179 -3Q131 15 94 46Q56 78 35 118Q14 159 14 203Q14 266 114 266Q142 266 156 261Q171 256 180 244Q189 231 198 208Q198 208 204 196Q211 183 229 170Q247 158 282 158Q309 158 328 165Q347 172 358 185Q368 198 368 215Q368 235 358 248Q348 261 331 267Q314 273 291 273Q269 273 248 276Q227 279 214 297Q200 315 200 360Q200 406 214 424Q227 441 248 444Q270 446 292 446Q312 446 326 448Q339 451 346 458Q353 465 353 478Q353 493 346 504Q338 514 324 520Q310 525 291 525Q267 525 253 519Q239 513 232 504Q224 494 219 485Q200 443 168 434Q137 426 93 450Q50 476 44 505Q38 534 58 574Q58 573 64 586Q69 598 84 617Q99 636 124 656Q149 675 188 688Q227 701 281 701Q344 701 392 681Q439 661 472 629Q504 597 520 558Q537 520 537 482Q537 445 524 420Q512 394 496 380Q479 365 468 359Q477 353 491 342Q505 330 518 312Q532 294 542 270Q551 247 551 217Q551 148 516 94Q481 41 420 10Q359 -21 281 -21Z"],
  "4": [551, "M430 -8Q385 -8 366 6Q347 19 343 40Q339 62 339 84V188H96Q51 188 32 202Q13 215 9 236Q5 258 5 280Q5 291 6 298Q6 305 8 312L85 623Q98 678 123 689Q148 700 198 688Q235 678 256 660Q276 641 270 615L208 360H339V605Q339 627 343 646Q347 666 366 679Q386 692 432 692Q477 692 496 678Q515 665 519 644Q523 623 523 600V83Q523 60 518 39Q514 18 495 5Q476 -8 430 -8Z"],
  "5": [493, "M236 -22Q189 -22 153 -12Q117 -1 92 13Q68 27 56 38Q43 48 43 48Q28 61 16 76Q5 90 5 109Q5 125 14 142Q23 158 42 177Q57 194 72 202Q88 211 104 211Q119 211 134 204Q150 196 172 178Q172 178 178 174Q183 170 196 166Q208 162 230 162Q251 162 266 169Q280 176 288 188Q295 201 295 219Q295 236 287 249Q279 262 265 270Q251 277 233 277Q221 277 212 274Q204 271 200 268Q195 264 194 263Q184 254 171 246Q158 239 138 239Q123 239 107 244Q91 249 73 259Q41 276 28 289Q16 302 16 318L53 602Q55 617 61 638Q67 660 86 676Q105 693 145 693L374 692Q397 692 418 688Q438 684 452 664Q465 645 465 598Q465 555 452 536Q440 518 420 514Q400 511 379 511H225L218 458Q221 459 224 459Q227 459 230 460Q232 460 235 460H240Q287 460 330 442Q373 423 406 390Q440 357 460 315Q479 273 479 226Q479 156 447 100Q415 44 360 11Q305 -22 236 -22Z"],
  "6": [521, "M267 -21Q188 -21 132 14Q75 48 44 112Q14 177 14 266Q14 342 32 407Q50 472 84 524Q117 577 164 614Q212 651 272 671Q331 691 400 691Q422 691 442 687Q462 683 475 664Q488 645 488 599Q488 554 474 535Q461 516 440 512Q419 508 396 508Q351 508 320 496Q288 484 268 466Q247 448 235 430Q223 412 218 400Q214 388 214 388L202 399Q202 399 212 404Q223 408 240 412Q256 416 274 416Q337 416 390 387Q443 358 475 311Q507 264 507 208Q507 144 475 92Q443 40 388 10Q334 -21 267 -21ZM263 150Q285 150 299 156Q313 161 320 173Q326 185 326 203Q326 218 319 229Q312 240 299 246Q286 252 269 252Q249 252 234 246Q218 240 210 230Q202 219 202 205Q202 186 208 174Q214 161 228 156Q241 150 263 150Z"],
  "7": [522, "M193 -9Q148 -9 129 1Q110 11 106 30Q101 48 101 71Q101 123 114 171Q126 219 146 263Q167 307 190 346Q214 384 236 416Q258 447 274 470Q291 493 296 507H96Q74 507 53 512Q32 516 18 535Q5 554 5 599Q5 644 18 663Q31 682 50 686Q70 690 91 690H426Q472 690 490 676Q509 663 513 642Q517 621 517 598Q517 559 500 516Q483 472 457 426Q431 381 401 334Q371 288 345 242Q319 196 302 152Q285 109 285 69Q285 47 280 29Q276 11 256 1Q237 -9 193 -9Z"],
  "8": [541, "M273 -22Q200 -22 142 10Q83 41 48 96Q14 150 14 219Q14 252 25 280Q36 307 51 327Q66 347 78 358Q91 370 94 372Q97 375 84 366Q99 356 94 360Q88 363 74 379Q59 395 46 422Q34 449 34 485Q34 547 66 596Q98 646 152 676Q207 705 273 705Q338 705 391 676Q444 646 476 595Q507 544 507 481Q507 457 499 436Q491 414 480 398Q469 381 460 371Q451 361 450 359Q448 357 458 366Q446 375 449 372Q452 370 464 358Q477 346 492 326Q506 306 516 278Q527 251 527 219Q527 162 504 117Q481 72 444 41Q406 10 362 -6Q317 -22 273 -22ZM272 153Q295 153 311 160Q327 168 336 182Q344 196 344 215Q344 234 336 248Q327 261 310 268Q294 275 270 275Q247 275 230 268Q214 261 206 248Q197 234 197 215Q197 196 206 182Q215 168 232 160Q248 153 272 153ZM272 444Q289 444 300 449Q312 454 318 464Q324 473 324 486Q324 499 318 508Q311 518 300 523Q288 528 271 528Q255 528 243 523Q231 518 225 508Q219 499 219 486Q219 473 226 464Q232 454 244 449Q256 444 272 444Z"],
  "9": [521, "M117 -10Q96 -10 76 -6Q57 -1 44 18Q32 37 32 82Q32 128 46 146Q59 165 80 169Q102 173 125 173Q170 173 202 185Q233 197 254 215Q274 233 286 251Q297 269 302 281Q306 293 306 293L319 282Q319 282 308 278Q298 274 281 270Q264 265 246 265Q184 265 131 294Q78 323 46 370Q14 417 14 472Q14 537 46 589Q78 641 132 672Q186 702 253 702Q332 702 389 668Q446 633 476 569Q507 505 507 415Q507 339 489 274Q471 208 438 156Q404 103 356 66Q308 29 248 10Q188 -10 117 -10ZM252 429Q273 429 288 434Q303 440 311 451Q319 462 319 476Q319 496 312 508Q306 520 292 526Q279 531 257 531Q235 531 221 526Q207 520 200 508Q194 497 194 478Q194 464 202 452Q209 441 222 435Q235 429 252 429Z"],
  "+": [490, "M245 24Q204 24 187 36Q170 49 166 68Q163 87 163 107V404Q163 424 166 442Q170 461 188 473Q205 485 246 485Q287 485 304 473Q321 461 324 442Q328 423 328 403V106Q328 86 324 67Q321 48 304 36Q287 24 245 24ZM91 172Q73 172 55 176Q37 179 26 196Q14 214 14 255Q14 297 26 314Q39 331 58 334Q78 338 98 338H394Q414 338 433 334Q452 331 464 314Q476 296 476 254Q476 213 464 196Q453 179 436 176Q418 172 399 172Z"],
  "?": [476, "M236 234Q194 234 176 246Q159 257 156 275Q152 293 152 312V319Q152 351 162 370Q173 389 190 400Q206 412 225 420Q244 427 260 434Q277 442 288 454Q298 465 298 485Q298 514 282 527Q266 540 230 540Q214 540 203 536Q192 532 186 526Q181 521 178 515Q168 485 156 468Q143 451 124 448Q105 444 73 456Q39 470 24 483Q8 496 6 514Q5 532 14 561Q15 564 22 580Q28 595 42 616Q56 638 80 659Q105 680 142 694Q178 708 230 708Q296 708 348 678Q401 649 432 600Q462 550 462 488Q462 443 448 410Q434 378 413 357Q392 336 370 324Q349 312 334 307Q318 302 315 302L322 314V304Q322 287 318 270Q314 254 296 244Q278 234 236 234ZM233 -10Q175 -10 156 12Q138 34 138 87Q138 109 142 131Q146 153 166 168Q186 182 234 182Q293 182 312 160Q330 138 330 85Q330 63 326 41Q322 19 302 4Q281 -10 233 -10Z"],
};
const TINGGI_GLIF = 700;

const bentukGlif = (path: string) => {
  const hasil = new THREE.ShapePath();
  let x = 0;
  let y = 0;
  for (const [, perintah, isi] of path.matchAll(/([MLHVQZ])([^MLHVQZ]*)/g)) {
    const n = (isi.match(/-?\d+/g) ?? []).map(Number);
    if (perintah === "M") {
      [x, y] = n;
      hasil.moveTo(x, y);
    } else if (perintah === "Q") {
      for (let i = 0; i < n.length; i += 4) {
        hasil.quadraticCurveTo(n[i], n[i + 1], n[i + 2], n[i + 3]);
        [x, y] = [n[i + 2], n[i + 3]];
      }
    } else if (perintah !== "Z") {
      if (perintah === "H") {
        x = n[0];
      } else if (perintah === "V") {
        y = n[0];
      } else {
        [x, y] = n;
      }
      hasil.lineTo(x, y);
    }
  }
  return hasil.toShapes();
};

const Teks3D: React.FC<{
  isi: string;
  tinggi: number;
  tebal: number;
  warna: string;
}> = ({ isi, tinggi, tebal, warna }) => {
  const geometri = useMemo(() => {
    let x = 0;
    const bentuk = [...isi].flatMap((huruf) => {
      const [lebar, path] = GLIF[huruf];
      const geser = x;
      x += lebar;
      return bentukGlif(path).map((shape) => ({ shape, geser }));
    });
    const skala = tinggi / TINGGI_GLIF;
    return bentuk.map(({ shape, geser }) => {
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: tebal / skala,
        curveSegments: 8,
        bevelSize: 10,
        bevelThickness: 14,
        bevelSegments: 3,
      });
      g.translate(geser - x / 2, -TINGGI_GLIF / 2, 0);
      g.scale(skala, skala, skala);
      return g;
    });
  }, [isi, tinggi, tebal]);

  return (
    <>
      {geometri.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <meshStandardMaterial color={warna} roughness={0.35} />
        </mesh>
      ))}
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Kamera, cahaya, dan panggung                                         */
/* ------------------------------------------------------------------ */

const Kamera: React.FC = () => {
  const frame = useCurrentFrame();
  const camera = useThree((state) => state.camera);

  useLayoutEffect(() => {
    const t = [0, SOAL, HITUNG, JAWAB - 4, JAWAB + 8, JAWAB + 18, JAWAB + 36, PENUTUP, TOTAL];
    const sudut = halus(frame, t, [-0.62, -0.2, -0.14, 0.16, 0.3, 0.26, 0.02, -0.06, -0.34]);
    const jarak = halus(frame, t, [17.5, 19.8, 20, 19, 12.5, 12.5, 20, 19.8, 20]);
    const tinggi = halus(frame, t, [1.6, 4.2, 4.6, 4.9, 5.2, 5.2, 4.8, 4.6, 3.2]);
    const fokusX = halus(frame, t, [0, 0, 0, 0, 1.7, 1.7, 0, 0, 0]);
    const fokusY = halus(frame, t, [3.6, 3.4, 3.4, 3.4, 4.3, 4.3, 3.4, 3.4, 3.6]);
    camera.position.set(
      fokusX + Math.sin(sudut) * jarak,
      tinggi,
      Math.cos(sudut) * jarak,
    );
    camera.lookAt(fokusX, fokusY, 0);
  }, [camera, frame]);

  return null;
};

const Pantulan: React.FC = () => {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const target = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.22;
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  return null;
};

const Cahaya: React.FC = () => {
  const frame = useCurrentFrame();
  // Panggung meredup selama hitung mundur, lalu terang saat jawaban muncul.
  const terang = interpolate(
    frame,
    [HITUNG, HITUNG + 20, JAWAB - 20, JAWAB, JAWAB + 6, JAWAB + 30],
    [1, 0.72, 0.5, 0.5, 1.2, 1],
    clamp,
  );
  const sorot = interpolate(
    frame,
    [HITUNG, HITUNG + 20, JAWAB, JAWAB + 20],
    [0, 1, 1, 0.35],
    clamp,
  );
  const x = halus(frame, [0, TOTAL], [8, 5.5]);

  return (
    <>
      <hemisphereLight args={["#fff4dc", "#ff9d4d", 0.7 * terang]} />
      <directionalLight
        position={[x, 8.5, 9]}
        intensity={3.1 * terang}
        color="#fff0d2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={5}
        shadow-normalBias={0.04}
      >
        <orthographicCamera attach="shadow-camera" args={[-11, 11, 11, -9, 0.5, 40]} />
      </directionalLight>
      {/* Lampu sorot ke kotak jawaban */}
      <spotLight
        position={[5.5, 11, 8]}
        target-position={[2.36, 3.6, 0]}
        intensity={420 * sorot}
        angle={0.2}
        penumbra={0.7}
        color="#fff3d6"
      />
      <pointLight position={[-6, 3, 4]} intensity={30} color="#7fa2ff" />
    </>
  );
};

/** Lantai dan dinding studio yang menyambung lewat lengkungan. */
const Panggung: React.FC = () => {
  const geometri = useMemo(() => {
    const DEPAN = 22;
    const BELAKANG = -1.2;
    const JARI = 1.6;
    const lantai = DEPAN - BELAKANG;
    const busur = (Math.PI / 2) * JARI;
    const panjang = lantai + busur + 24;
    const g = new THREE.PlaneGeometry(70, panjang, 1, 120);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = p.getY(i) + panjang / 2;
      if (s < lantai) {
        p.setXYZ(i, p.getX(i), 0, DEPAN - s);
      } else if (s < lantai + busur) {
        const a = (s - lantai) / JARI;
        p.setXYZ(i, p.getX(i), JARI * (1 - Math.cos(a)), BELAKANG - JARI * Math.sin(a));
      } else {
        p.setXYZ(i, p.getX(i), JARI + s - lantai - busur, BELAKANG - JARI);
      }
    }
    g.computeVertexNormals();
    return g;
  }, []);

  return (
    <mesh geometry={geometri} receiveShadow>
      <meshStandardMaterial color={WARNA.latar} roughness={0.85} />
    </mesh>
  );
};

/* ------------------------------------------------------------------ */
/* Menara angka, selisih, hitung mundur, konfeti                        */
/* ------------------------------------------------------------------ */

const JARAK_X = 1.18;
const posisiX = (i: number) => (i - 2) * JARAK_X;
const tinggiTiang = (i: number) => 0.8 + i * 0.62;
const puncak = (i: number) => tinggiTiang(i) + 1;

const Menara: React.FC<{ i: number }> = ({ i }) => {
  const frame = useCurrentFrame();
  const jawaban = i === DERET.length - 1;
  const h = tinggiTiang(i);
  const tiang = useMemo(() => new RoundedBoxGeometry(0.86, h, 0.86, 4, 0.08), [h]);
  const kotak = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 5, 0.14), []);

  const mulai = waktuBalik(i);
  const balik = spring({
    frame: frame - mulai,
    fps: FPS,
    config: { damping: jawaban ? 13 : 14, stiffness: jawaban ? 70 : 110 },
  });
  const putaran = jawaban ? Math.PI * 3 : Math.PI;
  const lompat =
    Math.sin(Math.PI * interpolate(frame, [mulai, mulai + 16], [0, 1], clamp)) *
    (jawaban ? 0.9 : 0.45);

  // Kotak jawaban bergetar makin kuat menjelang waktu habis.
  const tegang = jawaban
    ? interpolate(frame, [HITUNG + 60, JAWAB, JAWAB + 1], [0, 1, 0], clamp)
    : 0;
  const goyang =
    tegang * 0.07 * Math.sin(frame * 1.7) +
    (frame < SOAL + 30 ? 0.06 * Math.sin(frame / 9 + i) : 0);
  const membesar = jawaban
    ? 1 + 0.1 * interpolate(frame, [JAWAB, JAWAB + 12], [0, 1], clamp)
    : 1;

  return (
    <group position={[posisiX(i), 0, 0]}>
      <mesh geometry={tiang} position={[0, h / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color={jawaban ? WARNA.merahMuda : WARNA.biruMuda}
          roughness={0.5}
        />
      </mesh>
      <group
        position={[0, h + 0.5 * membesar + lompat, 0]}
        rotation={[0, balik * putaran, goyang]}
        scale={membesar}
      >
        <mesh geometry={kotak} castShadow receiveShadow>
          <meshStandardMaterial
            color={jawaban ? WARNA.merah : WARNA.biru}
            roughness={0.32}
          />
        </mesh>
        <group position={[0, 0, 0.47]}>
          <Teks3D isi="?" tinggi={0.62} tebal={0.08} warna={WARNA.krem} />
        </group>
        <group position={[0, 0, -0.47]} rotation={[0, Math.PI, 0]}>
          <Teks3D
            isi={String(DERET[i])}
            tinggi={DERET[i] < 10 ? 0.58 : 0.48}
            tebal={0.08}
            warna={WARNA.krem}
          />
        </group>
      </group>
    </group>
  );
};

const Selisih: React.FC<{ i: number }> = ({ i }) => {
  const frame = useCurrentFrame();
  const terakhir = i === SELISIH.length - 1;
  const warna = terakhir ? WARNA.merah : WARNA.navy;
  const x = posisiX(i) + JARAK_X / 2;
  const y = puncak(i + 1) + 0.42;

  const busur = useMemo(() => {
    const kurva = new THREE.CubicBezierCurve3(
      new THREE.Vector3(posisiX(i) + 0.1, puncak(i) + 0.1, 0),
      new THREE.Vector3(posisiX(i) + 0.1, y + 0.05, 0),
      new THREE.Vector3(posisiX(i + 1) - 0.12, y + 0.25, 0),
      new THREE.Vector3(posisiX(i + 1) - 0.12, puncak(i + 1) + 0.2, 0),
    );
    return new THREE.TubeGeometry(kurva, 40, 0.045, 8);
  }, [i, y]);

  const mulai = waktuSelisih(i);
  if (frame < mulai) {
    return null;
  }
  const gambar = interpolate(frame, [mulai, mulai + 9], [0, 1], clamp);
  busur.setDrawRange(0, Math.floor(gambar * 40) * 8 * 6);
  const muncul = spring({
    frame: frame - mulai - 3,
    fps: FPS,
    config: { damping: 11, stiffness: 160 },
  });

  return (
    <>
      <mesh geometry={busur} castShadow>
        <meshStandardMaterial color={warna} roughness={0.4} />
      </mesh>
      <group position={[x - 0.12, y + 0.5, 0]} scale={Math.max(0.001, muncul)}>
        <Teks3D isi={`+${SELISIH[i]}`} tinggi={0.44} tebal={0.1} warna={warna} />
      </group>
    </>
  );
};

const HitungMundur: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame - HITUNG;
  const sisa = interpolate(t, [0, JAWAB - HITUNG], [1, 0], clamp);
  const masuk = spring({ frame: t + 8, fps: FPS, config: { damping: 14 } });
  if (frame < HITUNG - 8 || frame >= JAWAB) {
    return null;
  }
  const detik = Math.min(4, Math.max(0, Math.floor(t / FPS)));
  const dalamDetik = Math.max(0, t - detik * FPS);
  const denyut = 1 + 0.35 * Math.exp(-dalamDetik / 4);
  const warna = detik >= 3 ? WARNA.merah : WARNA.navy;

  return (
    <group position={[0, 6.05, 0]} scale={masuk}>
      <mesh castShadow>
        <torusGeometry args={[0.98, 0.07, 10, 72]} />
        <meshStandardMaterial color={WARNA.krem} roughness={0.5} />
      </mesh>
      {/* Berkurang searah jarum jam, mulai dari atas */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <torusGeometry args={[0.98, 0.12, 12, 72, Math.max(0.001, sisa * Math.PI * 2)]} />
        <meshStandardMaterial color={warna} roughness={0.35} />
      </mesh>
      <group scale={denyut} rotation={[0, 0.25 * Math.sin(frame / 14), 0]}>
        <group position={[0, 0, -0.12]}>
          <Teks3D isi={String(5 - detik)} tinggi={1} tebal={0.24} warna={warna} />
        </group>
      </group>
    </group>
  );
};

const KONFETI = new Array(70).fill(0).map((_, i) => ({
  vx: (random(`kx-${i}`) - 0.62) * 0.2,
  vy: 0.13 + random(`ky-${i}`) * 0.15,
  vz: (random(`kz-${i}`) - 0.35) * 0.13,
  warna: [WARNA.merah, WARNA.biru, WARNA.krem, WARNA.biruMuda][i % 4],
}));

const Konfeti: React.FC = () => {
  const t = useCurrentFrame() - JAWAB - 3;
  if (t < 0) {
    return null;
  }
  return (
    <>
      {KONFETI.map(({ vx, vy, vz, warna }, i) => {
        const g = 0.0065;
        const y0 = puncak(4);
        const jatuh = (vy + Math.sqrt(vy * vy + 2 * g * y0)) / g;
        const w = Math.min(t, jatuh); // berhenti saat menyentuh lantai
        const diLantai = t >= jatuh;
        return (
          <mesh
            key={i}
            position={[
              posisiX(4) + vx * w,
              Math.max(0.03, y0 + vy * w - (g * w * w) / 2),
              0.7 + vz * w,
            ]}
            rotation={diLantai ? [0, i, 0] : [w * 0.2 + i, i, w * 0.15]}
            castShadow
          >
            <boxGeometry args={[0.16, 0.04, 0.1]} />
            <meshStandardMaterial color={warna} roughness={0.5} />
          </mesh>
        );
      })}
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Teks layar dan tempat klip                                           */
/* ------------------------------------------------------------------ */

type Baris = { isi: React.ReactNode; gaya: "besar" | "sedang" | "kecil"; mulai?: number };

/** Teks yang masuk per baris; dipakai di dalam Sequence. */
const Judul: React.FC<{ baris: Baris[]; keluar?: number; bawah?: boolean }> = ({
  baris,
  keluar,
  bawah,
}) => {
  const frame = useCurrentFrame();
  const opacity = keluar ? interpolate(frame, [keluar - 7, keluar], [1, 0], clamp) : 1;
  return (
    <div className={bawah ? "judul bawah" : "judul"} style={{ opacity }}>
      {baris.map(({ isi, gaya, mulai = 0 }, i) => {
        const masuk = spring({
          frame: frame - mulai,
          fps: FPS,
          config: { damping: 13, stiffness: 150 },
        });
        return (
          <div
            key={i}
            className={gaya}
            style={{
              opacity: Math.min(1, masuk * 2),
              transform: `translateY(${(1 - masuk) * 60}px) scale(${0.75 + masuk * 0.25})`,
            }}
          >
            {isi}
          </div>
        );
      })}
    </div>
  );
};

const Klip: React.FC<{ berkas: string }> = ({ berkas }) => (
  <AbsoluteFill style={{ backgroundColor: WARNA.latar }}>
    <OffthreadVideo
      src={staticFile(berkas)}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
    />
  </AbsoluteFill>
);

/* ------------------------------------------------------------------ */
/* Efek suara: gelombang dihitung di sini, lalu dibungkus sebagai WAV   */
/* ------------------------------------------------------------------ */

const LAJU = 44100;

const buatSuara = (durasi: number, gelombang: (t: number) => number) => {
  const n = Math.floor(durasi * LAJU);
  const data = new DataView(new ArrayBuffer(44 + n * 2));
  const tulis = (posisi: number, teks: string) =>
    [...teks].forEach((h, i) => data.setUint8(posisi + i, h.charCodeAt(0)));
  tulis(0, "RIFF");
  data.setUint32(4, 36 + n * 2, true);
  tulis(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true); // PCM
  data.setUint16(22, 1, true); // mono
  data.setUint32(24, LAJU, true);
  data.setUint32(28, LAJU * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  tulis(36, "data");
  data.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / LAJU;
    // Ujung dihaluskan supaya tidak terdengar "klik".
    const tepi = Math.min(1, t / 0.003, (durasi - t) / 0.01);
    const nilai = Math.max(-1, Math.min(1, gelombang(t) * tepi));
    data.setInt16(44 + i * 2, nilai * 32767, true);
  }
  let biner = "";
  for (const b of new Uint8Array(data.buffer)) {
    biner += String.fromCharCode(b);
  }
  return `data:audio/wav;base64,${btoa(biner)}`;
};

const sinus = (hz: number, t: number) => Math.sin(2 * Math.PI * hz * t);

/** Nada mirip marimba. */
const nada = (hz: number, t: number, redam = 9) =>
  t < 0
    ? 0
    : Math.exp(-t * redam) * (sinus(hz, t) + 0.3 * sinus(hz * 4, t) * Math.exp(-t * 25));

/** Desis lembut: derau yang disaring, naik lalu turun. */
const desis = (durasi: number) => {
  let benih = 7;
  let saring = 0;
  return buatSuara(durasi, (t) => {
    benih = (benih * 16807) % 2147483647;
    const p = t / durasi;
    saring += (0.04 + 0.22 * p) * ((benih / 2147483647) * 2 - 1 - saring);
    return saring * Math.sin(Math.PI * p) ** 2 * 0.9;
  });
};

const TANGGA = [523.25, 587.33, 659.25, 783.99, 1046.5]; // do re mi sol do

type Suara = { mulai: number; src: string; bagian?: "pembuka" | "penutup" };

const buatDaftarSuara = (): Suara[] => {
  const letup = TANGGA.map((hz) => buatSuara(0.35, (t) => 0.45 * nada(hz, t, 13)));
  const detak = buatSuara(0.12, (t) => 0.5 * nada(880, t, 45));
  const detakAkhir = buatSuara(0.16, (t) => 0.6 * nada(1318.5, t, 32));
  const wus = desis(0.5);
  const benar = buatSuara(1.6, (t) =>
    [523.25, 659.25, 783.99, 1046.5].reduce(
      (jumlah, hz, i) => jumlah + 0.24 * nada(hz, t - i * 0.07, 3.2),
      0,
    ),
  );
  const tutup = buatSuara(1.4, (t) =>
    [783.99, 659.25, 783.99, 1046.5].reduce(
      (jumlah, hz, i) => jumlah + 0.26 * nada(hz, t - i * 0.13, 5),
      0,
    ),
  );
  return [
    { mulai: 0, src: wus, bagian: "pembuka" },
    { mulai: 6, src: letup[0], bagian: "pembuka" },
    { mulai: 16, src: letup[2], bagian: "pembuka" },
    { mulai: 26, src: letup[4], bagian: "pembuka" },
    ...[0, 1, 2, 3].map((i) => ({ mulai: waktuBalik(i), src: letup[i] })),
    ...[0, 1, 2, 3, 4].map((i) => ({
      mulai: HITUNG + i * FPS,
      src: i >= 3 ? detakAkhir : detak,
    })),
    { mulai: JAWAB - 11, src: wus },
    { mulai: JAWAB, src: benar },
    ...SELISIH.map((_, i) => ({ mulai: waktuSelisih(i), src: letup[i + 1] })),
    { mulai: PENUTUP, src: tutup, bagian: "penutup" },
  ];
};

/* ------------------------------------------------------------------ */
/* Komposisi                                                            */
/* ------------------------------------------------------------------ */

const DeretAngka: React.FC = () => {
  const { width, height } = useVideoConfig();
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [tunggu] = useState(() => delayRender("Memuat font"));
  const suara = useMemo(buatDaftarSuara, []);
  const klipPembuka = cariKlip("pembuka");
  const klipPenutup = cariKlip("penutup");

  useEffect(() => {
    document.fonts
      .load('700 100px "Fredoka"')
      .then(() => continueRender(tunggu))
      .catch(cancelRender);
  }, [tunggu, continueRender, cancelRender]);

  return (
    <AbsoluteFill style={{ backgroundColor: WARNA.latar }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        gl={{ toneMapping: THREE.NeutralToneMapping }}
        camera={{ fov: 35, near: 0.1, far: 80 }}
      >
        <Kamera />
        <Pantulan />
        <Cahaya />
        <Panggung />
        {DERET.map((_, i) => (
          <Menara key={i} i={i} />
        ))}
        {SELISIH.map((_, i) => (
          <Selisih key={i} i={i} />
        ))}
        <HitungMundur />
        <Konfeti />
      </ThreeCanvas>

      <Sequence name="Pembuka" durationInFrames={SOAL}>
        {klipPembuka ? <Klip berkas={klipPembuka} /> : null}
        {!klipPembuka || HOOK_DI_ATAS_KLIP ? (
          <Judul
            keluar={SOAL}
            baris={[
              { isi: "Bisa jawab", gaya: "besar", mulai: -4 },
              { isi: "dalam", gaya: "sedang", mulai: 10 },
              { isi: <span className="aksen">5 detik?</span>, gaya: "besar", mulai: 20 },
            ]}
          />
        ) : null}
      </Sequence>

      <Sequence name="Soal" from={SOAL} durationInFrames={JAWAB - SOAL}>
        <Judul baris={[{ isi: "Angka berikutnya?", gaya: "sedang" }]} />
      </Sequence>

      <Sequence name="Jawaban" from={JAWAB} durationInFrames={PENUTUP - JAWAB}>
        <Judul
          baris={[
            {
              isi: (
                <>
                  Jawabannya <span className="aksen">{DERET[4]}</span>
                </>
              ),
              gaya: "sedang",
            },
            { isi: `Selisihnya ${SELISIH.join(", ")}`, gaya: "kecil", mulai: 24 },
          ]}
        />
        <Sequence from={54} layout="none">
          <Judul
            bawah
            baris={[{ isi: `${DERET[3]} + ${SELISIH[3]} = ${DERET[4]}`, gaya: "sedang" }]}
          />
        </Sequence>
      </Sequence>

      <Sequence name="Penutup" from={PENUTUP}>
        {klipPenutup ? (
          <Klip berkas={klipPenutup} />
        ) : (
          <Judul
            baris={[
              { isi: "Kamu berhasil?", gaya: "sedang" },
              { isi: "Tulis di komentar!", gaya: "kecil", mulai: 12 },
            ]}
          />
        )}
      </Sequence>

      {suara
        .filter(
          ({ bagian }) =>
            !(bagian === "pembuka" && klipPembuka) &&
            !(bagian === "penutup" && klipPenutup),
        )
        .map(({ mulai, src }, i) => (
          <Sequence key={i} from={mulai} name={`Suara ${i + 1}`} layout="none">
            <Html5Audio src={src} />
          </Sequence>
        ))}
    </AbsoluteFill>
  );
};

export const Root: React.FC = () => (
  <Composition
    id="001-deret-angka"
    component={DeretAngka}
    durationInFrames={TOTAL}
    fps={FPS}
    width={1080}
    height={1920}
  />
);
