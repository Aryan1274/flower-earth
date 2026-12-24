import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BUTTERFLY_MIN_ALTITUDE, EARTH_RADIUS } from '../utils/constants';
import { QUALITY } from '../utils/deviceTier';
import { getSurfaceRadius } from '../utils/earthTexture';

const BUTTERFLY_COUNT = QUALITY.globeButterflyCount;
const WING_COLORS = ['#67e8f9', '#f472b6', '#c084fc', '#fde047', '#7dd3fc'];

function createButterflyWingGeometry() {
  const shape = new THREE.Shape();
  // Upper + lower right wing silhouette; mirrored for left wing
  shape.moveTo(0, 0.008);
  shape.bezierCurveTo(0.025, 0.035, 0.06, 0.032, 0.055, 0.006);
  shape.bezierCurveTo(0.05, -0.005, 0.025, -0.004, 0.015, -0.006);
  shape.bezierCurveTo(0.042, -0.012, 0.038, -0.034, 0.012, -0.032);
  shape.bezierCurveTo(0.004, -0.03, 0, -0.014, 0, -0.008);

  const rightWing = new THREE.ShapeGeometry(shape, 6);
  // Lay wings flat in XZ plane (z = forward, x = wingspan)
  rightWing.rotateX(-Math.PI / 2);

  const leftWing = rightWing.clone();
  leftWing.scale(-1, 1, 1);

  // Merge non-indexed triangles
  const r = rightWing.toNonIndexed();
  const l = leftWing.toNonIndexed();
  const rPos = r.getAttribute('position').array;
  const lPos = l.getAttribute('position').array;

  const combined = new Float32Array(rPos.length + lPos.length);
  combined.set(rPos, 0);
  combined.set(lPos, rPos.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(combined, 3));
  geo.computeVertexNormals();
  return geo;
}

export default function Butterflies({
  povStateRef,
  gatherTarget,
  isButterflyPOV,
  isTransitioning,
}) {
  const meshRef = useRef(null);
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const wingGeo = useMemo(() => createButterflyWingGeometry(), []);

  // Initialize flight states across the globe
  const statesRef = useRef(null);
  if (!statesRef.current) {
    const list = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      const u = (i + 0.5) / BUTTERFLY_COUNT;
      const phi = Math.acos(1 - 2 * u);
      const theta = Math.PI * (3 - Math.sqrt(5)) * i;

      const normal = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      ).normalize();

      const tangent = new THREE.Vector3()
        .crossVectors(Math.abs(normal.y) < 0.9 ? up : new THREE.Vector3(1, 0, 0), normal)
        .normalize();

      const spin = new THREE.Quaternion().setFromAxisAngle(normal, (i * 1.7) % (Math.PI * 2));
      tangent.applyQuaternion(spin).normalize();

      list.push({
        normal,
        forward: tangent,
        altitude: BUTTERFLY_MIN_ALTITUDE + (i % 5) * 0.065,
        speed: 1.05 + (i % 4) * 0.18,
        wanderPhase: i * 1.37,
        bobPhase: i * 2.13,
        scale: 1.25 + (i % 3) * 0.25,
        color: new THREE.Color(WING_COLORS[i % WING_COLORS.length]),
      });
    }
    statesRef.current = list;
  }

  const material = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            float bPhase = instanceMatrix[3][0] * 3.1 + instanceMatrix[3][2] * 2.7;
          #else
            float bPhase = 0.0;
          #endif
          float flap = sin(uTime * 11.5 + bPhase) * 0.85;
          float wingDist = abs(position.x);
          transformed.y += sin(flap) * wingDist * 0.95;
          transformed.x *= (1.0 - (1.0 - cos(flap)) * 0.25);
          `
        );
    };
    mat.customProgramCacheKey = () => 'butterfly-wing-flap-v1';
    return mat;
  }, [timeUniform]);

  useEffect(() => {
    if (!meshRef.current || !statesRef.current) return;
    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      meshRef.current.setColorAt(i, statesRef.current[i].color);
    }
    if (meshRef.current.instanceColor) {
      meshRef.current.instanceColor.needsUpdate = true;
    }
  }, []);

  useEffect(() => {
    return () => {
      wingGeo.dispose();
      material.dispose();
    };
  }, [wingGeo, material]);

  const scratch = useMemo(
    () => ({
      rotAxis: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      basis: new THREE.Matrix4(),
      right: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      scaleVec: new THREE.Vector3(),
    }),
    []
  );

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    timeUniform.value = t;

    const mesh = meshRef.current;
    const list = statesRef.current;
    if (!mesh || !list) return;

    const dt = Math.min(delta, 0.05);
    const { rotAxis, quat, basis, right, pos, scaleVec } = scratch;

    for (let i = 0; i < list.length; i++) {
      const b = list[i];

      // In active Butterfly POV, CameraRig steers Butterfly #0 directly
      if (i === 0 && isButterflyPOV && !isTransitioning && povStateRef?.current) {
        b.normal.copy(povStateRef.current.normal);
        b.forward.copy(povStateRef.current.forward);
        pos.copy(povStateRef.current.position);
      } else if (gatherTarget && i >= 1 && i <= 5) {
        const gNormal = gatherTarget.normal;
        const upRef = Math.abs(gNormal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        const t1 = new THREE.Vector3().crossVectors(upRef, gNormal).normalize();
        const t2 = new THREE.Vector3().crossVectors(gNormal, t1).normalize();

        const orbitAngle = t * 1.45 + (i * Math.PI * 2) / 5;
        const orbitRadius = 0.58 + (i % 2) * 0.14;
        const orbitAlt = 0.95 + Math.sin(t * 2.6 + i) * 0.08;
        const gSurfaceR = getSurfaceRadius(gNormal.x, gNormal.y, gNormal.z);

        pos
          .copy(gNormal)
          .multiplyScalar(gSurfaceR + orbitAlt)
          .addScaledVector(t1, Math.cos(orbitAngle) * orbitRadius)
          .addScaledVector(t2, Math.sin(orbitAngle) * orbitRadius);

        b.normal.copy(pos).normalize();
        b.forward
          .set(0, 0, 0)
          .addScaledVector(t1, -Math.sin(orbitAngle))
          .addScaledVector(t2, Math.cos(orbitAngle))
          .normalize();
      } else {
        // Graceful curved wandering along the sphere
        const turn = Math.sin(t * 0.75 + b.wanderPhase) * 0.65 * dt;
        quat.setFromAxisAngle(b.normal, turn);
        b.forward.applyQuaternion(quat).normalize();

        // Advance along great circle
        const angle = (b.speed * dt) / EARTH_RADIUS;
        rotAxis.crossVectors(b.normal, b.forward).normalize();
        quat.setFromAxisAngle(rotAxis, angle);

        b.normal.applyQuaternion(quat).normalize();
        b.forward.applyQuaternion(quat);
        b.forward.addScaledVector(b.normal, -b.forward.dot(b.normal)).normalize();

        const bob = Math.sin(t * 3.2 + b.bobPhase) * 0.05;
        const surfaceR = getSurfaceRadius(b.normal.x, b.normal.y, b.normal.z);
        const r = surfaceR + b.altitude + bob;
        pos.copy(b.normal).multiplyScalar(r);
      }

      right.crossVectors(b.normal, b.forward).normalize();
      basis.makeBasis(right, b.normal, b.forward);
      quat.setFromRotationMatrix(basis);
      scaleVec.setScalar(b.scale);

      basis.compose(pos, quat, scaleVec);
      mesh.setMatrixAt(i, basis);

      // Expose Butterfly #0 as the POV butterfly when not user-steered
      if (
        i === 0 &&
        (!isButterflyPOV || isTransitioning) &&
        povStateRef?.current
      ) {
        povStateRef.current.normal.copy(b.normal);
        povStateRef.current.forward.copy(b.forward);
        povStateRef.current.position.copy(pos);
      }
    }

    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[wingGeo, material, BUTTERFLY_COUNT]}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
