import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { prefersReducedMotion } from '../lib/gsap';

/** Soft circular sprite used for every point so they read as glowing dots, not squares. */
const createDotTexture = (): THREE.CanvasTexture => {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.85)');
    gradient.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
};

/**
 * Lightweight Three.js star-field that sits behind the hero copy.
 * - gentle continuous drift + pointer parallax (eased, never jumpy)
 * - static single render for reduced-motion users
 * - fully disposed on unmount / StrictMode remount
 */
const HeroParticles: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
    } catch {
      // WebGL unavailable (older device / restricted browser): hero still looks fine.
      return;
    }

    const width = mount.clientWidth || window.innerWidth;
    const height = mount.clientHeight || window.innerHeight;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, width / Math.max(height, 1), 0.1, 100);
    camera.position.z = 14;

    const parallax = new THREE.Group();
    const field = new THREE.Group();
    parallax.add(field);
    scene.add(parallax);

    const texture = createDotTexture();
    const palette = [new THREE.Color(0xc8ff2e), new THREE.Color(0x76d68f), new THREE.Color(0xffffff)];
    const clouds: THREE.Points[] = [];

    const createCloud = (count: number, size: number, opacity: number) => {
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);

      for (let i = 0; i < count; i += 1) {
        positions[i * 3] = (Math.random() - 0.5) * 40 - 3;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 24;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 12;

        const roll = Math.random();
        const color = roll < 0.62 ? palette[0] : roll < 0.86 ? palette[1] : palette[2];
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const material = new THREE.PointsMaterial({
        size,
        map: texture,
        transparent: true,
        opacity,
        vertexColors: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      });

      const points = new THREE.Points(geometry, material);
      field.add(points);
      clouds.push(points);
    };

    const count = window.innerWidth < 768 ? 320 : 850;
    createCloud(count, 0.09, 0.5);
    createCloud(Math.round(count / 22), 0.3, 0.7);

    const pointer = { x: 0, y: 0 };
    const onPointerMove = (event: PointerEvent) => {
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    };

    const onResize = () => {
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    const render = () => {
      const t = clock.getElapsedTime();
      field.rotation.y = t * 0.008;
      field.rotation.z = Math.sin(t * 0.12) * 0.02;
      // Lerp towards the pointer target — this is what gives the buttery ease-in feel.
      parallax.rotation.x += (-pointer.y * 0.09 - parallax.rotation.x) * 0.045;
      parallax.rotation.y += (pointer.x * 0.12 - parallax.rotation.y) * 0.045;
      renderer.render(scene, camera);
    };

    let raf = 0;
    if (prefersReducedMotion()) {
      render();
    } else {
      const tick = () => {
        render();
        raf = requestAnimationFrame(tick);
      };
      tick();
      window.addEventListener('pointermove', onPointerMove);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      clouds.forEach((points) => {
        points.geometry.dispose();
        (points.material as THREE.PointsMaterial).dispose();
      });
      texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 opacity-80"
    />
  );
};

export default HeroParticles;
