import { loadFont } from "@remotion/google-fonts/Fredoka";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  interpolateColors,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import * as THREE from "three";

const { fontFamily } = loadFont("normal", {
  weights: ["700"],
  subsets: ["latin"],
});

/* ------------------------------------------------------------------ */
/* Alur gerak. Roket selalu berada di sekitar titik pusat (0, 0, 0);    */
/* dunia di sekelilingnya yang turun, sehingga ketiga adegan menyambung */
/* tanpa potongan.                                                      */
/* ------------------------------------------------------------------ */

const SCENE = 150; // 5 detik
const LIFTOFF = 105;
const BASE_Y = -1.45; // ujung bawah sirip roket = permukaan landasan

type Vec3 = [number, number, number];

const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

const smooth = (frame: number, input: number[], output: number[]) =>
  interpolate(frame, input, output, {
    ...clamp,
    easing: Easing.inOut(Easing.sin),
  });

/** Ketinggian roket: dipercepat selama 40 frame, lalu melaju konstan. */
const altitude = (frame: number) => {
  const t = Math.max(0, frame - LIFTOFF);
  return t < 40 ? 0.0025 * t * t : 4 + 0.2 * (t - 40);
};

const cameraAt = (frame: number): { position: Vec3; target: Vec3 } => {
  const angle = smooth(
    frame,
    [0, SCENE, SCENE * 2, SCENE * 3],
    [-0.5, 0.18, -0.06, 0.08],
  );
  const distance = smooth(frame, [0, 110, 200, 300, 450], [13.5, 12, 13, 13, 14.5]);
  const height = smooth(frame, [0, 110, 210, 320, 450], [3.4, 2.4, -0.6, 0.2, 1]);
  return {
    position: [Math.sin(angle) * distance, height, Math.cos(angle) * distance],
    target: [0, 0.9, 0],
  };
};

const CameraRig: React.FC = () => {
  const frame = useCurrentFrame();
  const camera = useThree((state) => state.camera);

  useLayoutEffect(() => {
    const { position, target } = cameraAt(frame);
    camera.position.set(...position);
    camera.lookAt(...target);
  }, [camera, frame]);

  return null;
};

/* ------------------------------------------------------------------ */
/* Objek                                                                */
/* ------------------------------------------------------------------ */

const Mat: React.FC<{ color: string }> = ({ color }) => (
  <meshLambertMaterial color={color} flatShading />
);

const createFin = () => {
  const shape = new THREE.Shape();
  shape.moveTo(0.45, -0.3);
  shape.lineTo(1.1, -0.95);
  shape.lineTo(1.1, BASE_Y);
  shape.lineTo(0.4, -0.95);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: false,
  });
  geometry.translate(0, 0, -0.07);
  return geometry;
};

const Rocket: React.FC = () => {
  const frame = useCurrentFrame();
  const fin = useMemo(createFin, []);

  const thrust = interpolate(
    frame,
    [78, 92, LIFTOFF, 135],
    [0, 0.35, 0.8, 1],
    clamp,
  );
  const flicker = 1 + 0.12 * Math.sin(frame * 1.9) + 0.07 * Math.sin(frame * 3.1);

  // Bergetar sesaat sebelum lepas landas, lalu melayang lembut.
  const rumble = interpolate(frame, [78, 100, 118, 135], [0, 1, 1, 0], clamp);
  const flying = smooth(frame, [125, 185], [0, 1]);
  const inSpace = smooth(frame, [290, 360], [0, 1]);

  const x =
    rumble * 0.025 * Math.sin(frame * 2.7) +
    flying * 0.22 * Math.sin((frame - 125) / 26);
  const y =
    rumble * 0.015 * Math.sin(frame * 3.3) +
    flying * 0.12 * Math.sin((frame - 125) / 17);
  const tilt = -flying * 0.1 * Math.cos((frame - 125) / 26) - inSpace * 0.22;
  const roll = flying * 0.35 * Math.sin((frame - 125) / 38);

  return (
    <group position={[x, y, 0]} rotation={[0, roll, tilt]}>
      {/* Badan */}
      <mesh position={[0, -0.75, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.62, 0.45, 0.5, 12]} />
        <Mat color="#e9edf7" />
      </mesh>
      <mesh position={[0, -0.39, 0]} castShadow>
        <cylinderGeometry args={[0.65, 0.63, 0.22, 12]} />
        <Mat color="#ff5a5f" />
      </mesh>
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.6, 0.63, 0.7, 12]} />
        <Mat color="#ffffff" />
      </mesh>
      <mesh position={[0, 0.61, 0]} castShadow>
        <cylinderGeometry args={[0.46, 0.6, 0.4, 12]} />
        <Mat color="#ffffff" />
      </mesh>

      {/* Hidung */}
      <mesh position={[0, 1.03, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.47, 0.44, 12]} />
        <Mat color="#ff5a5f" />
      </mesh>
      <mesh position={[0, 1.43, 0]} castShadow>
        <coneGeometry args={[0.24, 0.36, 12]} />
        <Mat color="#ff5a5f" />
      </mesh>

      {/* Jendela */}
      <mesh position={[0, 0.16, 0.6]}>
        <torusGeometry args={[0.26, 0.07, 8, 16]} />
        <Mat color="#ffc83d" />
      </mesh>
      <mesh position={[0, 0.16, 0.6]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.25, 0.25, 0.08, 16]} />
        <Mat color="#3cc8f4" />
      </mesh>
      <mesh position={[-0.08, 0.24, 0.65]}>
        <circleGeometry args={[0.06, 8]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>

      {/* Sirip */}
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          geometry={fin}
          rotation={[0, Math.PI / 4 + (i * Math.PI) / 2, 0]}
          castShadow
        >
          <Mat color="#ff8a3d" />
        </mesh>
      ))}

      {/* Mesin */}
      <mesh position={[0, -1.1, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.4, 0.22, 12]} />
        <Mat color="#4a5078" />
      </mesh>

      {/* Api */}
      {thrust > 0 ? (
        <group position={[0, -1.2, 0]} scale={[1, thrust * flicker, 1]}>
          <mesh position={[0, -0.6, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.35, 1.2, 9]} />
            <meshBasicMaterial
              color="#ff7a1a"
              transparent
              opacity={0.85}
              depthWrite={false}
            />
          </mesh>
          <mesh
            position={[0, -0.38, 0]}
            rotation={[Math.PI, 0, 0]}
            renderOrder={1}
          >
            <coneGeometry args={[0.24, 0.76, 9]} />
            <meshBasicMaterial color="#fff09a" transparent />
          </mesh>
        </group>
      ) : null}
    </group>
  );
};

const Tree: React.FC<{ position: Vec3; size: number }> = ({ position, size }) => (
  <group position={position} scale={size}>
    <mesh position={[0, 0.2, 0]} castShadow>
      <cylinderGeometry args={[0.1, 0.14, 0.5, 6]} />
      <Mat color="#a9693f" />
    </mesh>
    <mesh position={[0, 0.8, 0]} castShadow>
      <coneGeometry args={[0.55, 0.9, 7]} />
      <Mat color="#22b573" />
    </mesh>
    <mesh position={[0, 1.3, 0]} castShadow>
      <coneGeometry args={[0.4, 0.75, 7]} />
      <Mat color="#3bd488" />
    </mesh>
  </group>
);

const TREES: { position: Vec3; size: number }[] = [
  { position: [-3, 0, -2.4], size: 1.25 },
  { position: [-2.1, 0, -3.6], size: 0.95 },
  { position: [2.2, 0, -2.6], size: 1.3 },
  { position: [3.3, 0, -1.6], size: 1 },
  { position: [1.3, 0, -4], size: 0.9 },
  { position: [-3.6, 0, 0], size: 0.9 },
  { position: [2.4, 0, 1.6], size: 0.65 },
];

const ROCKS: { position: Vec3; size: number }[] = [
  { position: [-1.9, 0.05, 2.2], size: 0.26 },
  { position: [-1.5, 0.03, 2.5], size: 0.15 },
  { position: [2.7, 0.08, 0.5], size: 0.3 },
];

const LaunchIsland: React.FC = () => {
  const frame = useCurrentFrame();
  const y = BASE_Y - altitude(frame);
  if (y < -16) {
    return null;
  }

  // Lengan menara membuka sebelum roket lepas landas.
  const arm = smooth(frame, [55, 85], [0, 1.3]);

  return (
    <group position={[0, y, 0]}>
      {/* Landasan */}
      <mesh position={[0, -0.06, 0]} receiveShadow>
        <cylinderGeometry args={[1.35, 1.35, 0.12, 12]} />
        <Mat color="#ffc83d" />
      </mesh>
      <mesh position={[0, -0.15, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.6, 1.8, 0.22, 12]} />
        <Mat color="#8b93bd" />
      </mesh>

      {/* Menara peluncuran */}
      <group position={[-1.3, 0, -0.75]}>
        {[-0.2, 0.2].flatMap((px) =>
          [-0.2, 0.2].map((pz) => (
            <mesh key={`${px}${pz}`} position={[px, 1.4, pz]} castShadow>
              <boxGeometry args={[0.08, 3.1, 0.08]} />
              <Mat color="#5b6bd6" />
            </mesh>
          )),
        )}
        {[0.4, 1.1, 1.8, 2.5].map((py) => (
          <mesh key={py} position={[0, py, 0]} castShadow>
            <boxGeometry args={[0.52, 0.1, 0.52]} />
            <Mat color="#7f8dee" />
          </mesh>
        ))}
        <mesh position={[0, 3.05, 0]}>
          <octahedronGeometry args={[0.16]} />
          <meshBasicMaterial color={frame % 30 < 15 ? "#ff5a5f" : "#ffd0d2"} />
        </mesh>
        <group position={[0, 2.15, 0.2]} rotation={[0, arm, 0]}>
          <mesh position={[0.45, 0, 0]} castShadow>
            <boxGeometry args={[0.9, 0.12, 0.16]} />
            <Mat color="#ff8a3d" />
          </mesh>
        </group>
      </group>

      {/* Pulau */}
      <group position={[0, -0.25, 0]}>
        <mesh position={[0, -0.3, 0]} receiveShadow>
          <cylinderGeometry args={[5.4, 5.1, 0.6, 14]} />
          <Mat color="#7be382" />
        </mesh>
        <mesh position={[0, -2, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[5.1, 2.8, 14]} />
          <Mat color="#c98a5b" />
        </mesh>
        {TREES.map((tree, i) => (
          <Tree key={i} {...tree} />
        ))}
        {ROCKS.map(({ position, size }, i) => (
          <mesh key={i} position={position} castShadow>
            <dodecahedronGeometry args={[size]} />
            <Mat color="#b9c0dc" />
          </mesh>
        ))}
      </group>

      <Smoke />
    </group>
  );
};

const Smoke: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <>
      {new Array(26).fill(0).map((_, i) => {
        const t = (frame - 80 - i * 2) / 55;
        if (t <= 0 || t >= 1) {
          return null;
        }
        const angle = i * 2.4; // sudut emas: tersebar merata
        const reach = 0.5 + Easing.out(Easing.quad)(t) * 2.3;
        const size =
          Math.sin(Math.PI * Math.sqrt(t)) * (0.4 + random(`asap-${i}`) * 0.35);
        return (
          <mesh
            key={i}
            position={[
              Math.cos(angle) * reach,
              0.15 + t * 0.6,
              Math.sin(angle) * reach,
            ]}
            rotation={[i, i * 2, 0]}
            scale={Math.max(0.001, size)}
          >
            <icosahedronGeometry args={[1, 1]} />
            <Mat color="#fff4e6" />
          </mesh>
        );
      })}
    </>
  );
};

const PUFFS: { position: Vec3; size: number }[] = [
  { position: [0, 0, 0], size: 0.8 },
  { position: [0.85, -0.12, 0.1], size: 0.6 },
  { position: [-0.85, -0.1, 0], size: 0.62 },
  { position: [0.35, 0.4, -0.1], size: 0.55 },
  { position: [-1.4, -0.25, 0.05], size: 0.36 },
  { position: [1.4, -0.26, 0], size: 0.38 },
];

const CLOUDS = new Array(40).fill(0).map((_, i) => {
  const side = i % 2 === 0 ? 1 : -1;
  // Sebagian awan berada tepat di jalur roket agar tertembus, bergantian sisi.
  const onPath = i % 10 === 3;
  const pathSide = i % 20 === 3 ? 1 : -1;
  return {
    position: [
      onPath ? pathSide * 0.5 : side * (1.7 + random(`awan-x-${i}`) * 1.9),
      5.5 + i * 0.75,
      onPath ? 0.9 : -5 + random(`awan-z-${i}`) * 7,
    ] as Vec3,
    size: 0.65 + random(`awan-s-${i}`) * 0.5,
    turn: (random(`awan-r-${i}`) - 0.5) * 0.8,
  };
});

const Clouds: React.FC = () => {
  const frame = useCurrentFrame();
  const h = altitude(frame);
  return (
    <>
      {CLOUDS.map(({ position: [x, y, z], size, turn }, i) => {
        const currentY = y - h;
        if (currentY < -9 || currentY > 10) {
          return null;
        }
        return (
          <group
            key={i}
            position={[x + Math.sin(frame / 50 + i) * 0.15, currentY, z]}
            rotation={[0, turn, 0]}
            scale={size}
          >
            {PUFFS.map((puff, p) => (
              <mesh key={p} position={puff.position} scale={puff.size}>
                <icosahedronGeometry args={[1, 1]} />
                <Mat color="#ffffff" />
              </mesh>
            ))}
          </group>
        );
      })}
    </>
  );
};

const STARS = new Array(110).fill(0).map((_, i) => ({
  position: [
    (random(`bintang-x-${i}`) - 0.5) * 22,
    (random(`bintang-y-${i}`) - 0.5) * 30 + 2,
    -12 - random(`bintang-z-${i}`) * 5,
  ] as Vec3,
  size: 0.05 + random(`bintang-s-${i}`) ** 3 * 0.17,
  color: ["#ffffff", "#ffe27a", "#9fe8ff"][i % 3],
}));

const PLANETS: {
  position: Vec3;
  radius: number;
  color: string;
  spots: string;
  ring?: string;
}[] = [
  {
    position: [-2.3, 1.5, -5],
    radius: 1.15,
    color: "#ffb03b",
    spots: "#ff8a3d",
    ring: "#ffe6a3",
  },
  {
    position: [2.1, -2.3, -4],
    radius: 1.2,
    color: "#2fd3c0",
    spots: "#7be382",
  },
  { position: [2.4, 2.1, -7], radius: 0.65, color: "#ff7eb6", spots: "#ffb3d4" },
  { position: [-2, -3.7, -4], radius: 0.8, color: "#5b9dff", spots: "#a8d0ff" },
];

const SPOT_DIRECTIONS: Vec3[] = [
  [0.3, 0.45, 0.84],
  [-0.62, -0.1, 0.78],
  [0.45, -0.5, 0.74],
  [0.9, 0.1, -0.42],
  [-0.5, 0.6, -0.62],
];

const Space: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < 270) {
    return null;
  }

  const drift = (frame - 270) * 0.008;

  return (
    <>
      {STARS.map(({ position: [x, y, z], size, color }, i) => {
        const appear = interpolate(
          frame,
          [275 + (i % 20), 300 + (i % 20)],
          [0.001, 1],
          clamp,
        );
        const twinkle = 1 + 0.3 * Math.sin(frame / 7 + i * 1.7);
        return (
          <mesh key={i} position={[x, y - drift, z]} scale={size * appear * twinkle}>
            <octahedronGeometry args={[1]} />
            <meshBasicMaterial color={color} />
          </mesh>
        );
      })}

      {PLANETS.map(({ position: [x, y, z], radius, color, spots, ring }, i) => {
        const enter = spring({
          frame: frame - 288 - i * 7,
          fps,
          config: { damping: 18, stiffness: 60 },
        });
        return (
          <group
            key={color}
            position={[
              x,
              y + (1 - enter) * 9 + Math.sin(frame / 28 + i * 2) * 0.1,
              z,
            ]}
            scale={radius}
          >
            <group rotation={[0.2, (frame - 300) * 0.008, 0.15]}>
              <mesh>
                <icosahedronGeometry args={[1, 2]} />
                <Mat color={color} />
              </mesh>
              {SPOT_DIRECTIONS.map(([sx, sy, sz], s) => (
                <mesh
                  key={s}
                  position={[sx * 0.8, sy * 0.8, sz * 0.8]}
                  scale={0.25 + (s % 3) * 0.05}
                >
                  <icosahedronGeometry args={[1, 1]} />
                  <Mat color={spots} />
                </mesh>
              ))}
            </group>
            {ring ? (
              <mesh rotation={[1.25, 0.3, 0]} scale={[1, 1, 0.25]}>
                <torusGeometry args={[1.6, 0.16, 6, 28]} />
                <Mat color={ring} />
              </mesh>
            ) : null}
          </group>
        );
      })}
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Langit, teks, dan komposisi                                          */
/* ------------------------------------------------------------------ */

const Sky: React.FC = () => {
  const frame = useCurrentFrame();
  const stops = [0, 150, 265, 325];
  const top = interpolateColors(frame, stops, [
    "#45b4ff",
    "#2f9bff",
    "#3f7dff",
    "#1d1466",
  ]);
  const bottom = interpolateColors(frame, stops, [
    "#ffe7c2",
    "#c4efff",
    "#a9dcff",
    "#8a3fc4",
  ]);
  return (
    <AbsoluteFill
      style={{ background: `linear-gradient(180deg, ${top}, ${bottom})` }}
    />
  );
};

const Title: React.FC<{ lines: string[]; exit: boolean }> = ({ lines, exit }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = exit
    ? interpolate(frame, [SCENE - 12, SCENE - 1], [1, 0], clamp)
    : 1;

  return (
    <AbsoluteFill
      style={{
        paddingTop: 170,
        alignItems: "center",
        justifyContent: "flex-start",
        opacity,
      }}
    >
      {lines.map((line, i) => {
        const enter = spring({
          frame: frame - 6 - i * 6,
          fps,
          config: { damping: 15, stiffness: 120 },
        });
        return (
          <div
            key={line}
            style={{
              fontFamily,
              fontWeight: 700,
              // Baris terlebar ("Meluncur?") ±856px dari lebar 1080px.
              fontSize: 180,
              lineHeight: "185px",
              whiteSpace: "nowrap",
              color: "#ffffff",
              WebkitTextStroke: "22px #1f1a5e",
              paintOrder: "stroke fill",
              textShadow: "0 10px 0 #1f1a5e",
              opacity: Math.min(1, enter * 1.5),
              transform: `translateY(${(1 - enter) * 70}px) scale(${0.8 + enter * 0.2})`,
            }}
          >
            {line}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export const Video3D: React.FC = () => {
  const { width, height } = useVideoConfig();

  return (
    <AbsoluteFill>
      <Sky />
      <ThreeCanvas
        width={width}
        height={height}
        flat
        shadows="percentage"
        camera={{ fov: 35, near: 0.1, far: 80 }}
      >
        <CameraRig />
        <hemisphereLight args={["#ffffff", "#b9b4ff", 1.7]} />
        <directionalLight
          position={[5, 9, 7]}
          intensity={1.9}
          color="#fff3dc"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-radius={5}
          shadow-normalBias={0.03}
        >
          <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 0.5, 30]} />
        </directionalLight>
        <LaunchIsland />
        <Clouds />
        <Space />
        <Rocket />
      </ThreeCanvas>

      <Sequence durationInFrames={SCENE}>
        <Title lines={["Siap", "Meluncur?"]} exit />
      </Sequence>
      <Sequence from={SCENE} durationInFrames={SCENE}>
        <Title lines={["Wujudkan", "Idemu"]} exit />
      </Sequence>
      <Sequence from={SCENE * 2} durationInFrames={SCENE}>
        <Title lines={["Mulai", "Hari Ini"]} exit={false} />
      </Sequence>
    </AbsoluteFill>
  );
};
