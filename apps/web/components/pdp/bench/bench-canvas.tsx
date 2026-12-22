"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import type { BenchModel, GpuBench, MonitorBench } from "@/lib/pdp/bench-model";

interface BenchCanvasProps {
  model: BenchModel;
  focus: string | null;
  exploded: boolean;
}

const GPU_CAMERA = { position: [4.3, 3.8, 6.1] as [number, number, number], target: [0.15, 0.32, 0] as [number, number, number] };
const MONITOR_CAMERA = { position: [2.8, 1.9, 7.2] as [number, number, number], target: [0, 1.26, 0] as [number, number, number] };

/** Keeps the scene framed regardless of which aspect ratio the stage gets. */
function CameraSetup({
  position,
  target,
}: {
  position: [number, number, number];
  target: [number, number, number];
}) {
  const { camera, invalidate } = useThree();
  useEffect(() => {
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
    invalidate();
  }, [camera, invalidate, position, target]);
  return null;
}

/** Live WebGL "Spec Bench" scene — mounted lazily from BenchIsland. */
export default function BenchCanvas({ model, focus, exploded }: BenchCanvasProps) {
  return (
    <Canvas
      aria-hidden="true"
      dpr={[1, 1.75]}
      frameloop="demand"
      camera={
        model.kind === "gpu"
          ? { position: [4.3, 3.8, 6.1], fov: 27, near: 0.1, far: 60 }
          : { position: [3.1, 2.7, 5.9], fov: 27, near: 0.1, far: 60 }
      }
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0 }}
    >
      {model.kind === "gpu" ? (
        <GpuScene model={model} focus={focus} exploded={exploded} />
      ) : (
        <MonitorScene model={model} focus={focus} exploded={exploded} />
      )}
    </Canvas>
  );
}

/** Shared subtle pointer parallax + visibility handling for both scenes. */
function useParallaxRig(base: { x: number; y: number }) {
  const { gl, invalidate } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });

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
      target.current.x = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
      target.current.y = THREE.MathUtils.clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
      invalidate();
    }
    function onLeave() {
      target.current.x = 0;
      target.current.y = 0;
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

  useFrame((_, delta) => {
    if (document.hidden) return;
    const dt = Math.min(delta, 0.05);
    current.current.x = THREE.MathUtils.damp(current.current.x, target.current.x, 3.2, dt);
    current.current.y = THREE.MathUtils.damp(current.current.y, target.current.y, 3.2, dt);
    if (rootRef.current) {
      rootRef.current.rotation.x = base.x + current.current.y * 0.055;
      rootRef.current.rotation.y = base.y + current.current.x * 0.12;
      rootRef.current.rotation.z = 0;
    }
    if (Math.abs(current.current.x - target.current.x) > 0.002 || Math.abs(current.current.y - target.current.y) > 0.002) {
      invalidate();
    }
  });

  return rootRef;
}

interface InstanceTransform {
  pos: [number, number, number];
  scale: [number, number, number];
}

function Instances({
  geometry,
  material,
  transforms,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  transforms: InstanceTransform[];
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    transforms.forEach((t, i) => {
      dummy.position.set(...t.pos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(...t.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [transforms]);
  if (transforms.length === 0) return null;
  return <instancedMesh ref={ref} args={[geometry, material, transforms.length]} frustumCulled={false} />;
}

/* ------------------------------------------------------------------ */
/* GPU scene                                                           */
/* ------------------------------------------------------------------ */

function GpuScene({ model, focus, exploded }: { model: GpuBench; focus: string | null; exploded: boolean }) {
  const { invalidate } = useThree();
  const rootRef = useParallaxRig({ x: 0.05, y: -0.36 });
  const coolerRef = useRef<THREE.Group>(null);
  const liftRef = useRef(0);

  const length = model.lengthMm ?? 240;
  const width = THREE.MathUtils.clamp(length / 100, 1.9, 3.8);
  const height = width / 2.7;
  const depth = 1.14;
  const coolerTarget = exploded ? 0.9 : focus === "vram" ? 0.56 : 0;

  const psuTarget = model.recommendedPsuW ?? (model.tdpW ? Math.round((model.tdpW * 1.6) / 50) * 50 : null);
  const psuX = width / 2 + 0.78;
  const cellCount = 8;
  const litCells = psuTarget ? Math.max(2, Math.min(cellCount, Math.ceil((psuTarget / 1200) * cellCount))) : 0;

  const finGeometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const finMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#9fb0a8", roughness: 0.4, metalness: 0.8 }),
    [],
  );
  const tickMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#f6c56e",
        roughness: 0.32,
        metalness: 0.8,
        emissive: "#f0b858",
        emissiveIntensity: 0.35,
      }),
    [],
  );
  const fins = useMemo<InstanceTransform[]>(() => {
    const count = Math.max(12, Math.round(width * 9));
    const usable = width * 0.86;
    return Array.from({ length: count }, (_, i) => ({
      pos: [-usable / 2 + (usable * i) / Math.max(1, count - 1), 0.22, 0] as [number, number, number],
      scale: [0.032, 0.4, depth * 0.84] as [number, number, number],
    }));
  }, [width, depth]);

  const tickTransforms = useMemo<InstanceTransform[]>(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        pos: [-width / 2 + (width * i) / 8, 0.02, 0] as [number, number, number],
        scale: [0.03, 0.035, i === 0 || i === 8 ? 0.24 : 0.14] as [number, number, number],
      })),
    [width],
  );

  useEffect(() => {
    invalidate();
  }, [focus, exploded, invalidate]);

  useEffect(() => {
    return () => {
      finGeometry.dispose();
      finMaterial.dispose();
      tickMaterial.dispose();
    };
  }, [finGeometry, finMaterial, tickMaterial]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    liftRef.current = THREE.MathUtils.damp(liftRef.current, coolerTarget, 4.2, dt);
    if (coolerRef.current) coolerRef.current.position.y = 0.42 + liftRef.current;
    if (Math.abs(liftRef.current - coolerTarget) > 0.002) invalidate();
  });

  const vramCount = model.vramGb ?? 0;
  const vramPerRow = Math.max(1, Math.ceil(vramCount / 2));
  const vramSpacing = vramPerRow > 1 ? Math.min(0.2, (width - 0.9) / (vramPerRow - 1)) : 0;
  const vramX0 = -((vramPerRow - 1) * vramSpacing) / 2;
  const vramHot = focus === "vram";
  const lengthHot = focus === "length";
  const powerHot = focus === "power";

  return (
    <group ref={rootRef} rotation={[0.05, -0.36, 0]} position={[-0.5, 0.12, 0]}>
      <CameraSetup {...GPU_CAMERA} />
      <hemisphereLight args={["#a9dcca", "#03110c", 0.95]} />
      <directionalLight position={[5.5, 8, 6]} intensity={2.6} color="#fff1d8" />
      <directionalLight position={[-6, 4.5, -4]} intensity={1.5} color="#f0b858" />
      <ambientLight intensity={0.22} />

      {/* PCB */}
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[width, 0.07, depth]} />
        <meshStandardMaterial color="#0b1d17" roughness={0.55} metalness={0.3} />
      </mesh>
      {/* PCIe connector */}
      <mesh position={[0, 0.1, depth / 2 - 0.07]}>
        <boxGeometry args={[width * 0.4, 0.08, 0.06]} />
        <meshStandardMaterial color="#f0b858" roughness={0.3} metalness={0.85} emissive="#3a2405" emissiveIntensity={0.3} />
      </mesh>
      {/* die */}
      <mesh position={[0, 0.195, 0]}>
        <boxGeometry args={[0.46, 0.03, 0.44]} />
        <meshStandardMaterial color="#b9c6bf" roughness={0.4} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.215, 0]}>
        <boxGeometry args={[0.34, 0.03, 0.32]} />
        <meshStandardMaterial color="#263a32" roughness={0.3} metalness={0.65} />
      </mesh>

      {/* VRAM packages — one per GB */}
      {Array.from({ length: vramCount }).map((_, i) => {
        const row = i % 2;
        const col = Math.floor(i / 2);
        return (
          <mesh key={i} position={[vramX0 + col * vramSpacing, 0.2, row === 0 ? 0.3 : -0.3]}>
            <boxGeometry args={[0.11, 0.035, 0.14]} />
            <meshStandardMaterial
              color={vramHot ? "#f6c56e" : "#b07a2c"}
              roughness={0.32}
              metalness={0.8}
              emissive="#f0b858"
              emissiveIntensity={vramHot ? 0.85 : 0.16}
            />
          </mesh>
        );
      })}

      {/* CPU-style cooler block above the card */}
      <group ref={coolerRef} position={[0, 0.42, 0]}>
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[width * 0.92, 0.05, depth * 0.9]} />
          <meshStandardMaterial color="#1c2c26" roughness={0.45} metalness={0.6} />
        </mesh>
        <Instances geometry={finGeometry} material={finMaterial} transforms={fins} />
        {/* copper heatpipes */}
        {[-0.26, 0.26].map((z) => (
          <mesh key={z} position={[0, 0.44, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.032, 0.032, width * 0.88, 16]} />
            <meshStandardMaterial color="#e8a94a" roughness={0.28} metalness={0.9} emissive="#3a2405" emissiveIntensity={0.35} />
          </mesh>
        ))}
        {/* accent strip */}
        <mesh position={[-width * 0.3, 0.445, depth * 0.37]}>
          <boxGeometry args={[width * 0.24, 0.035, 0.06]} />
          <meshStandardMaterial color="#f0b858" roughness={0.3} metalness={0.85} emissive="#5a3a08" emissiveIntensity={0.5} />
        </mesh>
        {/* bracket */}
        <mesh position={[-width / 2 - 0.03, 0.08, 0.06]}>
          <boxGeometry args={[0.06, 0.78, 0.1]} />
          <meshStandardMaterial color="#93a59c" roughness={0.35} metalness={0.85} />
        </mesh>
      </group>

      {/* Length ruler */}
      <group position={[0, 0.06, depth / 2 + 0.2]}>
        <mesh>
          <boxGeometry args={[width, 0.03, 0.05]} />
          <meshStandardMaterial color="#e8a94a" roughness={0.3} metalness={0.85} emissive="#f0b858" emissiveIntensity={lengthHot ? 0.95 : 0.12} />
        </mesh>
        <Instances geometry={finGeometry} material={tickMaterial} transforms={tickTransforms} />
        {[-width / 2, width / 2].map((x) => (
          <mesh key={x} position={[x, 0.08, 0]}>
            <boxGeometry args={[0.035, 0.2, 0.05]} />
            <meshStandardMaterial color="#f0b858" roughness={0.3} metalness={0.85} emissive="#f0b858" emissiveIntensity={lengthHot ? 1 : 0.2} />
          </mesh>
        ))}
      </group>

      {/* Power supply readout */}
      {psuTarget ? (
        <group position={[psuX, 0, -0.05]}>
          <mesh position={[0, 0.28, 0]}>
            <boxGeometry args={[0.62, 0.5, 0.96]} />
            <meshStandardMaterial color="#0b1a15" roughness={0.55} metalness={0.35} emissive={powerHot ? "#f0b858" : "#000000"} emissiveIntensity={powerHot ? 0.12 : 0} />
          </mesh>
          <mesh position={[0, 0.28, 0.49]}>
            <boxGeometry args={[0.5, 0.34, 0.025]} />
            <meshStandardMaterial color="#12271f" roughness={0.5} metalness={0.4} />
          </mesh>
          {Array.from({ length: cellCount }).map((_, i) => {
            const lit = i < litCells;
            return (
              <mesh key={i} position={[-0.19 + (i % 4) * 0.126, 0.39 - Math.floor(i / 4) * 0.12, 0.51]}>
                <boxGeometry args={[0.09, 0.075, 0.025]} />
                <meshStandardMaterial
                  color={lit ? "#f0b858" : "#1c4032"}
                  roughness={0.4}
                  metalness={0.3}
                  emissive="#f0b858"
                  emissiveIntensity={lit ? (powerHot ? 1.1 : 0.42) : 0}
                />
              </mesh>
            );
          })}
          {/* power cable to the card */}
          <mesh position={[-(0.62 / 2 + 0.36), 0.16, -0.24]}>
            <boxGeometry args={[0.74, 0.045, 0.1]} />
            <meshStandardMaterial color={powerHot ? "#f0b858" : "#7c5a24"} roughness={0.45} metalness={0.6} emissive="#f0b858" emissiveIntensity={powerHot ? 0.5 : 0.05} />
          </mesh>
        </group>
      ) : null}

      {/* clearance indicator posts at both ends of the card */}
      {[-width / 2 - 0.1, width / 2 + 0.1].map((x) => (
        <mesh key={x} position={[x, 0.2, 0]}>
          <boxGeometry args={[0.025, 0.05, depth * 1.02]} />
          <meshStandardMaterial color="#2f6e57" roughness={0.4} metalness={0.5} emissive="#f0b858" emissiveIntensity={lengthHot ? 0.6 : 0.08} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Monitor scene                                                       */
/* ------------------------------------------------------------------ */

function MonitorScene({ model, focus, exploded }: { model: MonitorBench; focus: string | null; exploded: boolean }) {
  const { invalidate } = useThree();
  const rootRef = useParallaxRig({ x: 0.03, y: -0.28 });
  const panelRef = useRef<THREE.Group>(null);
  const liftRef = useRef(0);
  const sweepRef = useRef<THREE.Group>(null);
  const sweepPos = useRef(0);

  const aspect = model.widthPx && model.heightPx ? THREE.MathUtils.clamp(model.widthPx / model.heightPx, 1.2, 2.6) : 1.78;
  const sizeInch = model.sizeInch ?? 24;
  const width = THREE.MathUtils.clamp(sizeInch / 9, 2.2, 4.0);
  const height = width / aspect;
  const centerY = 1.72;
  const hz = model.refreshHz ?? 60;
  const liftTarget = exploded ? 0.42 : 0;

  const lineGeometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const lineMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#f0b858", transparent: true, opacity: 0.75 }),
    [],
  );

  const gridTransforms = useMemo<InstanceTransform[]>(() => {
    const items: InstanceTransform[] = [];
    for (let i = 1; i <= 3; i++) {
      items.push({
        pos: [-width / 2 + (width * i) / 4, centerY, 0.075] as [number, number, number],
        scale: [0.012, height, 0.008] as [number, number, number],
      });
    }
    for (let i = 1; i <= 2; i++) {
      items.push({
        pos: [0, centerY - height / 2 + (height * i) / 3, 0.075] as [number, number, number],
        scale: [width, 0.012, 0.008] as [number, number, number],
      });
    }
    return items;
  }, [width, height, centerY]);

  useEffect(() => {
    invalidate();
  }, [focus, exploded, invalidate]);

  useEffect(() => {
    return () => {
      lineGeometry.dispose();
      lineMaterial.dispose();
    };
  }, [lineGeometry, lineMaterial]);

  useFrame((_, delta) => {
    if (document.hidden) return;
    const dt = Math.min(delta, 0.05);
    liftRef.current = THREE.MathUtils.damp(liftRef.current, liftTarget, 4.2, dt);
    if (panelRef.current) panelRef.current.position.y = centerY + liftRef.current;
    let busy = Math.abs(liftRef.current - liftTarget) > 0.002;

    const drawing = focus === "refresh" && sweepRef.current;
    if (drawing && sweepRef.current) {
      const span = width * 0.82;
      const speed = (hz / 60) * 1.7;
      sweepPos.current = ((sweepPos.current + dt * speed) % 1 + 1) % 1;
      const x = -span / 2 + sweepPos.current * span;
      sweepRef.current.position.set(x, centerY + liftRef.current * 0.7 - height * 0.08, 0.095);
      sweepRef.current.visible = true;
      busy = true;
    } else if (sweepRef.current) {
      sweepRef.current.visible = false;
    }

    if (busy) invalidate();
  });

  const resHot = focus === "resolution";
  const sizeHot = focus === "size";
  const screenColor = model.isOled ? "#0b1f28" : "#0b2a22";
  const screenEmissive = model.isOled ? "#1f6f88" : "#2f8f6c";

  return (
    <group ref={rootRef} rotation={[0.03, -0.28, 0]} position={[0, 0.02, 0]}>
      <CameraSetup {...MONITOR_CAMERA} />
      <hemisphereLight args={["#a9dcca", "#03110c", 0.95]} />
      <directionalLight position={[5, 8, 6]} intensity={2.35} color="#fff1d8" />
      <directionalLight position={[-6, 4, -4]} intensity={1.45} color="#f0b858" />
      <ambientLight intensity={0.22} />

      {/* stand */}
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[width * 0.52, 0.06, 0.92]} />
        <meshStandardMaterial color="#0c1b15" roughness={0.5} metalness={0.45} />
      </mesh>
      <mesh position={[0, 0.065, 0.42]}>
        <boxGeometry args={[width * 0.34, 0.025, 0.05]} />
        <meshStandardMaterial color="#e8a94a" roughness={0.3} metalness={0.85} emissive="#3a2405" emissiveIntensity={0.3} />
      </mesh>
      <mesh position={[0, 0.72, -0.2]}>
        <boxGeometry args={[0.2, 1.3, 0.15]} />
        <meshStandardMaterial color="#1a2b24" roughness={0.45} metalness={0.65} />
      </mesh>

      {/* panel */}
      <group ref={panelRef} position={[0, centerY, 0]}>
        <mesh position={[0, 0, -0.01]}>
          <boxGeometry args={[width + 0.1, height + 0.1, 0.09]} />
          <meshStandardMaterial
            color="#0b1613"
            roughness={0.45}
            metalness={0.5}
            emissive={sizeHot ? "#f0b858" : "#000000"}
            emissiveIntensity={sizeHot ? 0.22 : 0}
          />
        </mesh>
        {/* screen */}
        <mesh position={[0, 0.01, 0.045]}>
          <boxGeometry args={[width, height, 0.02]} />
          <meshStandardMaterial
            color={screenColor}
            roughness={0.22}
            metalness={0.25}
            emissive={resHot ? "#f0b858" : screenEmissive}
            emissiveIntensity={resHot ? 0.28 : 0.32}
          />
        </mesh>
        {/* chin accent */}
        <mesh position={[0, -height / 2 - 0.03, 0.05]}>
          <boxGeometry args={[width * 0.24, 0.024, 0.02]} />
          <meshStandardMaterial color="#e8a94a" roughness={0.3} metalness={0.85} emissive="#3a2405" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[width / 2 - 0.16, -height / 2 - 0.03, 0.05]}>
          <boxGeometry args={[0.03, 0.03, 0.02]} />
          <meshStandardMaterial color="#0e3327" emissive="#5fd699" emissiveIntensity={1.4} />
        </mesh>

        {/* resolution grid (focus) */}
        {resHot ? <Instances geometry={lineGeometry} material={lineMaterial} transforms={gridTransforms} /> : null}

        {/* size outline (focus) */}
        {sizeHot ? (
          <group>
            {[
              { pos: [0, height / 2 + 0.08, 0.05] as [number, number, number], scale: [width + 0.24, 0.025, 0.02] as [number, number, number] },
              { pos: [0, -height / 2 - 0.08, 0.05] as [number, number, number], scale: [width + 0.24, 0.025, 0.02] as [number, number, number] },
              { pos: [-width / 2 - 0.1, 0, 0.05] as [number, number, number], scale: [0.025, height + 0.18, 0.02] as [number, number, number] },
              { pos: [width / 2 + 0.1, 0, 0.05] as [number, number, number], scale: [0.025, height + 0.18, 0.02] as [number, number, number] },
            ].map((box, i) => (
              <mesh key={i} position={box.pos}>
                <boxGeometry args={box.scale} />
                <meshStandardMaterial color="#f0b858" roughness={0.3} metalness={0.85} emissive="#f0b858" emissiveIntensity={0.9} />
              </mesh>
            ))}
          </group>
        ) : null}

        {/* motion sweep (refresh focus) */}
        <group ref={sweepRef} position={[0, 0, 0.095]} visible={false}>
          {[-3, -2, -1, 0].map((i) => (
            <mesh key={i} position={[-i * 0.13, 0, 0]}>
              <sphereGeometry args={[i === 0 ? 0.075 : 0.06 - Math.abs(i) * 0.012, 18, 14]} />
              <meshStandardMaterial
                color="#f0b858"
                emissive="#f0b858"
                emissiveIntensity={i === 0 ? 1.4 : 0.55}
                transparent
                opacity={i === 0 ? 1 : 0.55 - Math.abs(i) * 0.16}
                roughness={0.3}
              />
            </mesh>
          ))}
        </group>
      </group>

    </group>
  );
}
