import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useMediaQuery, useReducedMotion } from '@/hooks/useMediaQuery';
import { heroScroll } from '@/state/scrollState';
import { useTheme } from '@/theme/ThemeContext';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform float uSize;
  attribute float aRand;
  attribute vec3 aDir;
  varying float vRand;
  varying float vAlpha;

  void main() {
    float t = smoothstep(0.0, 1.0, uProgress);
    vec3 p = position;
    // Slow breathing along the thread.
    p += normalize(p) * sin(uTime * 0.6 + aRand * 6.2831) * 0.014;
    // As the page scrolls the knot comes undone: each point drifts out along its own direction.
    p += aDir * t * (1.2 + aRand * 4.5);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixelRatio * (0.55 + aRand * 0.9) * (1.0 - t * 0.45) / -mv.z;
    vRand = aRand;
    vAlpha = 1.0 - t * 0.88;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColA;
  uniform vec3 uColB;
  varying float vRand;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    gl_FragColor = vec4(mix(uColA, uColB, vRand), a * vAlpha);
  }
`;

/** Points sampled over a (2,3) torus-knot surface, the same knot as the logo. */
function buildKnotGeometry(copies: number): THREE.BufferGeometry {
  const base = new THREE.TorusKnotGeometry(1, 0.26, 260, 18, 2, 3);
  const src = base.getAttribute('position');
  const total = src.count * copies;
  const positions = new Float32Array(total * 3);
  const rands = new Float32Array(total);
  const dirs = new Float32Array(total * 3);
  const v = new THREE.Vector3();
  const d = new THREE.Vector3();

  for (let c = 0; c < copies; c++) {
    const jitter = c === 0 ? 0 : 0.05;
    for (let i = 0; i < src.count; i++) {
      const k = c * src.count + i;
      v.fromBufferAttribute(src, i);
      positions[k * 3] = v.x + (Math.random() - 0.5) * jitter;
      positions[k * 3 + 1] = v.y + (Math.random() - 0.5) * jitter;
      positions[k * 3 + 2] = v.z + (Math.random() - 0.5) * jitter;
      rands[k] = Math.random();
      d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        .addScaledVector(v.clone().normalize(), 0.7)
        .normalize();
      dirs[k * 3] = d.x;
      dirs[k * 3 + 1] = d.y;
      dirs[k * 3 + 2] = d.z;
    }
  }

  base.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rands, 1));
  geo.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
  return geo;
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function KnotPoints({ lite }: { lite: boolean }) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const invalidate = useThree((s) => s.invalidate);
  const group = useRef<THREE.Group>(null);
  const progress = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });

  const geometry = useMemo(() => buildKnotGeometry(lite ? 1 : 3), [lite]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uPixelRatio: { value: 1 },
      uSize: { value: 15 },
      uColA: { value: new THREE.Color() },
      uColB: { value: new THREE.Color() },
    }),
    [],
  );

  useEffect(() => {
    const dark = theme === 'dark';
    uniforms.uColA.value.set(dark ? '#6ED6D6' : '#0E747A');
    uniforms.uColB.value.set(dark ? '#EEEAE3' : '#14161E');
    invalidate();
  }, [theme, uniforms, invalidate]);

  useEffect(() => {
    if (reduced || !window.matchMedia('(hover: hover)').matches) return;
    const onMove = (e: PointerEvent): void => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reduced]);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const damp = THREE.MathUtils.damp;

    if (!reduced) uniforms.uTime.value += delta;
    progress.current = damp(progress.current, reduced ? 0 : heroScroll.progress, 5, delta);
    uniforms.uProgress.value = progress.current;
    uniforms.uPixelRatio.value = state.gl.getPixelRatio();

    // Composition: knot sits to the right on wide screens, above the copy on narrow ones.
    const wide = state.viewport.width > 6;
    const scale = (wide ? 1.05 : 0.78) * (1 + progress.current * 0.35);
    g.position.x = damp(g.position.x, wide ? state.viewport.width * 0.19 : 0, 3, delta);
    g.position.y = damp(g.position.y, wide ? 0 : 0.85, 3, delta);
    g.scale.setScalar(damp(g.scale.x, scale, 3, delta));

    if (!reduced) {
      g.rotation.y += delta * 0.16 * (1 - progress.current * 0.7);
      g.rotation.x = damp(g.rotation.x, 0.35 + pointer.current.y * 0.18, 2, delta);
      g.rotation.z = damp(g.rotation.z, pointer.current.x * -0.12, 2, delta);
    }
  });

  return (
    <group ref={group}>
      <points geometry={geometry}>
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          transparent
          depthWrite={false}
          blending={theme === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending}
        />
      </points>
    </group>
  );
}

export default function HeroKnot() {
  const reduced = useReducedMotion();
  const lite = useMediaQuery('(max-width: 767px)');
  const [supported] = useState(hasWebGL);
  const [visible, setVisible] = useState(true);
  const host = useRef<HTMLDivElement>(null);

  // Stop rendering entirely when the hero is off-screen.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? true));
    io.observe(el);
    return () => io.disconnect();
  }, [supported]);

  if (!supported) return null;

  return (
    <div ref={host} className="absolute inset-0" aria-hidden="true">
      <Canvas
        dpr={[1, lite ? 1.5 : 1.75]}
        camera={{ position: [0, 0, 5], fov: 40 }}
        gl={{ antialias: false, alpha: true, powerPreference: 'default' }}
        frameloop={reduced ? 'demand' : visible ? 'always' : 'never'}
      >
        <KnotPoints lite={lite} />
      </Canvas>
    </div>
  );
}
