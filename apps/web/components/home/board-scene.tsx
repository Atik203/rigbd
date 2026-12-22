"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

export type BoardFocus = "socket" | "ram" | "gpu" | "power" | null;

interface BoardSceneProps {
  exploded: boolean;
  focus: BoardFocus;
}

/** Procedurally built exploded RigBd mainboard (no external model assets). */
export default function BoardScene({ exploded, focus }: BoardSceneProps) {
  return (
    <Canvas
      aria-hidden="true"
      dpr={[1, 1.75]}
      frameloop="demand"
      camera={{ position: [6.4, 5.6, 7.4], fov: 26, near: 0.1, far: 60 }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0 }}
    >
      <BoardRig exploded={exploded} focus={focus} />
    </Canvas>
  );
}

const BASE_TILT = { x: -0.16, y: -0.42, z: -0.045 };

function damp(current: number, target: number, lambda: number, delta: number): number {
  return THREE.MathUtils.damp(current, target, lambda, delta);
}

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function BoardRig({ exploded, focus }: BoardSceneProps) {
  const { gl, invalidate } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const socketRef = useRef<THREE.Group>(null);
  const ramRef = useRef<THREE.Group>(null);
  const gpuRef = useRef<THREE.Group>(null);
  const powerRef = useRef<THREE.Group>(null);
  const chipsetRef = useRef<THREE.Group>(null);
  const vrmsRef = useRef<THREE.Group>(null);

  const pointerTarget = useRef({ x: 0, y: 0 });
  const pointerCurrent = useRef({ x: 0, y: 0 });
  // Starts slightly exploded and settles once on first view; "Exploded view" lifts it fully.
  const liftRef = useRef(0.8);

  const mats = useMemo(() => {
    return {
      mask: new THREE.MeshStandardMaterial({ color: "#0c3b2c", roughness: 0.55, metalness: 0.22 }),
      maskInner: new THREE.MeshStandardMaterial({ color: "#124a38", roughness: 0.6, metalness: 0.18 }),
      trace: new THREE.MeshStandardMaterial({ color: "#e8a94a", roughness: 0.32, metalness: 0.85, emissive: "#3a2405", emissiveIntensity: 0.35 }),
      gold: new THREE.MeshStandardMaterial({ color: "#f4c163", roughness: 0.22, metalness: 0.95, emissive: "#3a2405", emissiveIntensity: 0.3 }),
      silicon: new THREE.MeshStandardMaterial({ color: "#1b2622", roughness: 0.35, metalness: 0.6 }),
      socket: new THREE.MeshStandardMaterial({ color: "#24352e", roughness: 0.45, metalness: 0.55 }),
      metal: new THREE.MeshStandardMaterial({ color: "#b9c6bf", roughness: 0.38, metalness: 0.85 }),
      dark: new THREE.MeshStandardMaterial({ color: "#081410", roughness: 0.7, metalness: 0.25 }),
      chip: new THREE.MeshStandardMaterial({ color: "#111c17", roughness: 0.5, metalness: 0.35 }),
      ramBody: new THREE.MeshStandardMaterial({ color: "#15231e", roughness: 0.45, metalness: 0.5 }),
      ramTop: new THREE.MeshStandardMaterial({ color: "#e8a94a", roughness: 0.3, metalness: 0.85, emissive: "#5a3606", emissiveIntensity: 0.45 }),
      cap: new THREE.MeshStandardMaterial({ color: "#9aa8a2", roughness: 0.3, metalness: 0.8 }),
      ledGreen: new THREE.MeshStandardMaterial({ color: "#0e3327", emissive: "#5fd699", emissiveIntensity: 1.7, roughness: 0.4 }),
      ledCopper: new THREE.MeshStandardMaterial({ color: "#3a2b12", emissive: "#f0b858", emissiveIntensity: 1.5, roughness: 0.4 }),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  // Pointer parallax (relative to the canvas), only while the canvas is visible.
  useEffect(() => {
    const el = gl.domElement;
    let visible = true;
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) invalidate();
      },
      { threshold: 0.05 },
    );
    observer.observe(el);

    function onMove(e: PointerEvent) {
      if (!visible || document.hidden) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      pointerTarget.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerTarget.current.y = THREE.MathUtils.clamp(ny, -1, 1);
      invalidate();
    }
    function onLeave() {
      pointerTarget.current.x = 0;
      pointerTarget.current.y = 0;
      invalidate();
    }
    function onVisibility() {
      if (!document.hidden) invalidate();
    }

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [gl, invalidate]);

  // A new target (explode toggle / focus) wakes the on-demand loop.
  useEffect(() => {
    invalidate();
  }, [exploded, focus, invalidate]);

  useFrame((_state, delta) => {
    if (document.hidden) return;
    const dt = Math.min(delta, 0.05);
    const pointer = pointerCurrent.current;
    pointer.x = damp(pointer.x, pointerTarget.current.x, 3.2, dt);
    pointer.y = damp(pointer.y, pointerTarget.current.y, 3.2, dt);

    if (rootRef.current) {
      rootRef.current.rotation.x = BASE_TILT.x + pointer.y * 0.075;
      rootRef.current.rotation.y = BASE_TILT.y + pointer.x * 0.16;
      rootRef.current.rotation.z = BASE_TILT.z;
    }

    const liftTarget = exploded ? 1 : 0.14;
    liftRef.current = damp(liftRef.current, liftTarget, 4.2, dt);
    const p = liftRef.current;
    if (socketRef.current) socketRef.current.position.y = 0.02 + p * 0.55;
    if (vrmsRef.current) vrmsRef.current.position.y = p * 0.42;
    if (ramRef.current) {
      ramRef.current.position.y = p * 0.95;
      ramRef.current.position.x = p * 0.22;
    }
    if (gpuRef.current) gpuRef.current.position.y = 0.02 + p * 1.28;
    if (chipsetRef.current) chipsetRef.current.position.y = p * 0.42;
    if (powerRef.current) powerRef.current.position.y = p * 0.5;

    const pointerStill =
      Math.abs(pointer.x - pointerTarget.current.x) > 0.002 || Math.abs(pointer.y - pointerTarget.current.y) > 0.002;
    const liftSettling = Math.abs(liftRef.current - liftTarget) > 0.003;
    if (pointerStill || liftSettling) invalidate();
  });

  // Deterministic copper routing on the board top (instanced boxes + pads).
  const traceData = useMemo(() => {
    const rand = mulberry32(42);
    const segments: Array<{ pos: [number, number, number]; scale: [number, number, number]; rotY: number }> = [];
    const pads: Array<[number, number, number]> = [];
    for (let i = 0; i < 30; i++) {
      const x0 = -2.15 + rand() * 4.3;
      const z0 = -1.95 + rand() * 3.9;
      const len = 0.35 + rand() * 1.0;
      const dir = rand() > 0.5 ? 1 : -1;
      const x1 = THREE.MathUtils.clamp(x0 + dir * len, -2.25, 2.25);
      const z1 = THREE.MathUtils.clamp(z0 + (rand() > 0.5 ? 1 : -1) * (0.25 + rand() * 0.5), -2.1, 2.1);
      segments.push({
        pos: [(x0 + x1) / 2, 0.064, z0],
        scale: [Math.abs(x1 - x0), 0.012, 0.045],
        rotY: 0,
      });
      segments.push({
        pos: [x1, 0.064, (z0 + z1) / 2],
        scale: [0.045, 0.012, Math.abs(z1 - z0)],
        rotY: 0,
      });
      pads.push([x1, 0.072, z1]);
    }
    return { segments, pads };
  }, []);

  const unitBox = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const padCylinder = useMemo(() => new THREE.CylinderGeometry(0.055, 0.055, 0.028, 14), []);
  const capCylinder = useMemo(() => new THREE.CylinderGeometry(0.085, 0.085, 0.3, 16), []);

  // Instance matrices for traces + pads + capacitors.
  const applyMatrices = (mesh: THREE.InstancedMesh | null, items: Array<{ pos: [number, number, number]; scale: [number, number, number]; rotY?: number }>) => {
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    items.forEach((it, i) => {
      dummy.position.set(...it.pos);
      dummy.rotation.set(0, it.rotY ?? 0, 0);
      dummy.scale.set(...it.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };

  const tracesRef = useRef<THREE.InstancedMesh>(null);
  const padsRef = useRef<THREE.InstancedMesh>(null);
  const capsRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    applyMatrices(tracesRef.current, traceData.segments);
    applyMatrices(
      padsRef.current,
      traceData.pads.map((p) => ({ pos: p, scale: [1, 1, 1] })),
    );
  }, [traceData]);

  const capacitorItems = useMemo(() => {
    const items: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
    for (let i = 0; i < 7; i++) {
      items.push({ pos: [-2.02 + i * 0.19, 0.17, -1.72], scale: [1, 1, 1] });
    }
    for (let i = 0; i < 4; i++) {
      items.push({ pos: [-2.05, 0.17, -1.1 + i * 0.22], scale: [1, 1, 1] });
    }
    return items;
  }, []);
  useLayoutEffect(() => {
    applyMatrices(capsRef.current, capacitorItems);
  }, [capacitorItems]);

  const ramSlots: Array<{ x: number; populated: boolean }> = [
    { x: 0.55, populated: true },
    { x: 0.9, populated: false },
    { x: 1.25, populated: true },
    { x: 1.6, populated: false },
  ];

  const dim = (part: Exclude<BoardFocus, null>) => focus !== null && focus !== part;
  const dimOpacity = (part: Exclude<BoardFocus, null>) => (dim(part) ? 0.55 : 1);

  return (
    <>
      <hemisphereLight args={["#a9dcca", "#03110c", 0.85]} />
      <directionalLight position={[5.5, 8, 6]} intensity={2.3} color="#fff1d6" />
      <directionalLight position={[-6, 4.5, -4]} intensity={1.5} color="#f0b858" />
      <ambientLight intensity={0.22} />

      <group ref={rootRef} position={[0, 0.15, 0]}>
        {/* PCB substrate */}
        <mesh material={mats.mask} position={[0, 0, 0]}>
          <boxGeometry args={[4.8, 0.12, 4.4]} />
        </mesh>
        <mesh material={mats.maskInner} position={[0, 0.066, 0]}>
          <boxGeometry args={[4.48, 0.014, 4.08]} />
        </mesh>

        {/* Mounting holes */}
        {[
          [-2.15, -1.95],
          [2.15, -1.95],
          [-2.15, 1.95],
          [2.15, 1.95],
        ].map(([x, z]) => (
          <mesh key={`${x}:${z}`} material={mats.gold} position={[x, 0.08, z]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.1, 0.03, 10, 22]} />
          </mesh>
        ))}

        {/* Copper routing + pads */}
        <instancedMesh ref={tracesRef} args={[unitBox, mats.trace, traceData.segments.length]} frustumCulled={false} />
        <instancedMesh ref={padsRef} args={[padCylinder, mats.gold, traceData.pads.length]} frustumCulled={false} />

        {/* Power stage: capacitors + 24-pin connector */}
        <group ref={powerRef}>
          <instancedMesh ref={capsRef} args={[capCylinder, mats.cap, capacitorItems.length]} frustumCulled={false} />
          <mesh material={mats.chip} position={[1.92, 0.24, 1.55]}>
            <boxGeometry args={[0.24, 0.44, 0.86]} />
          </mesh>
          <mesh material={mats.gold} position={[1.78, 0.24, 1.55]}>
            <boxGeometry args={[0.04, 0.3, 0.7]} />
          </mesh>
          <mesh material={mats.chip} position={[-1.95, 0.2, 0.95]}>
            <boxGeometry args={[0.34, 0.36, 0.62]} />
          </mesh>
        </group>

        {/* VRM heatsinks */}
        <group ref={vrmsRef}>
          <mesh material={mats.metal} position={[-1.72, 0.24, -0.62]}>
            <boxGeometry args={[0.3, 0.42, 1.24]} />
          </mesh>
          <mesh material={mats.metal} position={[-0.64, 0.24, -1.42]}>
            <boxGeometry args={[1.16, 0.42, 0.3]} />
          </mesh>
          {[-1.81, -1.72, -1.63].map((x, i) => (
            <mesh key={i} material={mats.dark} position={[x, 0.47, -0.62]}>
              <boxGeometry args={[0.035, 0.06, 1.16]} />
            </mesh>
          ))}
          {[-0.98, -0.78, -0.58, -0.38, -0.18].map((x, i) => (
            <mesh key={`f${i}`} material={mats.dark} position={[x, 0.47, -1.42]}>
              <boxGeometry args={[0.05, 0.06, 0.24]} />
            </mesh>
          ))}
        </group>

        {/* CPU socket + IHS */}
        <group ref={socketRef} position={[-0.72, 0.02, -0.62]}>
          <mesh material={mats.socket} position={[0, 0.1, 0]}>
            <boxGeometry args={[1.12, 0.2, 1.12]} />
          </mesh>
          <mesh material={mats.dark} position={[0, 0.205, 0]}>
            <boxGeometry args={[0.92, 0.02, 0.92]} />
          </mesh>
          {[-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36].map((x) =>
            [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36].map((z) => (
              <mesh key={`${x}:${z}`} material={mats.gold} position={[x, 0.222, z]}>
                <boxGeometry args={[0.045, 0.018, 0.045]} />
              </mesh>
            )),
          )}
          <mesh material={mats.silicon} position={[0, 0.32, 0]}>
            <boxGeometry args={[0.6, 0.18, 0.6]} />
          </mesh>
          <mesh material={mats.gold} position={[0, 0.418, 0]}>
            <boxGeometry args={[0.68, 0.035, 0.68]} />
          </mesh>
        </group>

        {/* DIMM slots + populated sticks */}
        <group ref={ramRef} position={[0, 0, 0]}>
          {ramSlots.map((slot) => {
            if (!slot.populated) {
              return (
                <group key={slot.x} position={[slot.x, 0.2, -0.42]}>
                  <mesh material={mats.dark} position={[0, 0.16, 0]}>
                    <boxGeometry args={[0.11, 0.32, 2.0]} />
                  </mesh>
                  <mesh material={mats.chip} position={[0, 0.325, 0]}>
                    <boxGeometry args={[0.05, 0.02, 1.86]} />
                  </mesh>
                </group>
              );
            }
            return (
              <group key={slot.x} position={[slot.x, 0.14, -0.42]}>
                <mesh material={mats.ramBody} position={[0, 0.5, 0]}>
                  <boxGeometry args={[0.13, 0.92, 2.0]} />
                </mesh>
                <mesh material={mats.ramTop} position={[0, 0.985, 0]}>
                  <boxGeometry args={[0.15, 0.06, 2.02]} />
                </mesh>
                {[-0.62, -0.2, 0.22, 0.64].map((z, i) => (
                  <mesh key={i} material={mats.chip} position={[0.075, 0.56, z]}>
                    <boxGeometry args={[0.025, 0.36, 0.3]} />
                  </mesh>
                ))}
              </group>
            );
          })}
        </group>

        {/* Chipset heatsink + M.2 shield */}
        <group ref={chipsetRef}>
          <mesh material={mats.metal} position={[1.55, 0.13, 0.15]}>
            <boxGeometry args={[0.86, 0.14, 0.86]} />
          </mesh>
          <mesh material={mats.gold} position={[1.55, 0.205, 0.15]}>
            <boxGeometry args={[0.5, 0.02, 0.5]} />
          </mesh>
          <mesh material={mats.gold} position={[-0.1, 0.105, 0.2]}>
            <boxGeometry args={[1.18, 0.03, 0.36]} />
          </mesh>
          <mesh material={mats.chip} position={[-0.68, 0.11, 0.2]}>
            <boxGeometry args={[0.06, 0.035, 0.3]} />
          </mesh>
          <mesh material={mats.dark} position={[0.48, 0.11, 0.2]}>
            <boxGeometry args={[0.06, 0.035, 0.3]} />
          </mesh>
        </group>

        {/* Graphics card (raised bay) */}
        <group ref={gpuRef} position={[0, 0.02, 0]}>
          <mesh material={mats.dark} position={[0.14, 0.3, 1.3]}>
            <boxGeometry args={[2.92, 0.3, 1.06]} />
          </mesh>
          <mesh material={mats.silicon} position={[0.14, 0.47, 1.3]}>
            <boxGeometry args={[2.8, 0.06, 0.96]} />
          </mesh>
          <mesh material={mats.gold} position={[0.14, 0.51, 1.76]}>
            <boxGeometry args={[2.6, 0.035, 0.06]} />
          </mesh>
          {[-0.62, 0.88].map((x) => (
            <group key={x} position={[x, 0.51, 1.26]}>
              <mesh material={mats.chip} position={[0, 0.02, 0]}>
                <cylinderGeometry args={[0.38, 0.38, 0.06, 28]} />
              </mesh>
              <mesh material={mats.dark} position={[0, 0.06, 0]}>
                <cylinderGeometry args={[0.32, 0.32, 0.03, 24]} />
              </mesh>
              <mesh material={mats.metal} position={[0, 0.085, 0]}>
                <cylinderGeometry args={[0.08, 0.08, 0.04, 18]} />
              </mesh>
              {[0, 1, 2, 3, 4, 5].map((b) => {
                const angle = (b / 6) * Math.PI * 2;
                return (
                  <mesh
                    key={b}
                    material={mats.metal}
                    position={[Math.cos(angle) * 0.19, 0.08, Math.sin(angle) * 0.19]}
                    rotation={[0, -angle, 0.55]}
                  >
                    <boxGeometry args={[0.22, 0.018, 0.075]} />
                  </mesh>
                );
              })}
            </group>
          ))}
          <mesh material={mats.gold} position={[1.63, 0.34, 1.3]}>
            <boxGeometry args={[0.08, 0.1, 0.9]} />
          </mesh>
        </group>

        {/* Status LEDs */}
        <mesh material={mats.ledGreen} position={[1.98, 0.1, 0.72]}>
          <boxGeometry args={[0.05, 0.04, 0.12]} />
        </mesh>
        <mesh material={mats.ledCopper} position={[1.98, 0.1, 0.9]}>
          <boxGeometry args={[0.05, 0.04, 0.12]} />
        </mesh>
        <mesh material={mats.ledGreen} position={[-2.05, 0.1, 0.55]}>
          <boxGeometry args={[0.05, 0.04, 0.12]} />
        </mesh>

        {/* Focus outlines on the board */}
        <FocusOutline visible={focus === "socket"} center={[-0.72, -0.62]} size={[1.4, 1.4]} material={mats.gold} />
        <FocusOutline visible={focus === "ram"} center={[0.6, -0.42]} size={[1.86, 2.24]} material={mats.gold} />
        <FocusOutline visible={focus === "gpu"} center={[0.14, 1.3]} size={[3.16, 1.3]} material={mats.gold} />
        <FocusOutline visible={focus === "power"} center={[-1.4, -1.5]} size={[1.7, 0.9]} material={mats.gold} />
      </group>
    </>
  );
}

/** Four thin copper strips marking the focused component footprint on the PCB. */
function FocusOutline({
  visible,
  center,
  size,
  material,
}: {
  visible: boolean;
  center: [number, number];
  size: [number, number];
  material: THREE.Material;
}) {
  if (!visible) return null;
  const [cx, cz] = center;
  const [w, d] = size;
  const y = 0.092;
  const t = 0.05;
  return (
    <group>
      <mesh material={material} position={[cx, y, cz - d / 2]}>
        <boxGeometry args={[w, 0.016, t]} />
      </mesh>
      <mesh material={material} position={[cx, y, cz + d / 2]}>
        <boxGeometry args={[w, 0.016, t]} />
      </mesh>
      <mesh material={material} position={[cx - w / 2, y, cz]}>
        <boxGeometry args={[t, 0.016, d]} />
      </mesh>
      <mesh material={material} position={[cx + w / 2, y, cz]}>
        <boxGeometry args={[t, 0.016, d]} />
      </mesh>
    </group>
  );
}
