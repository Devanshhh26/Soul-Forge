import type * as THREE from 'three';

export interface CircleCollider {
  kind: 'circle';
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  kind: 'box';
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  cos: number;
  sin: number;
}

export type WorldCollider = CircleCollider | BoxCollider;

export function makeCircleCollider(x: number, z: number, radius: number): CircleCollider {
  return { kind: 'circle', x, z, radius };
}

export function makeBoxCollider(cx: number, cz: number, width: number, depth: number, rotY = 0): BoxCollider {
  return {
    kind: 'box',
    cx,
    cz,
    halfW: width * 0.5,
    halfD: depth * 0.5,
    cos: Math.cos(-rotY),
    sin: Math.sin(-rotY),
  };
}

/** Smoothly pushes an entity out of all overlapping circle & oriented box colliders (2 iterations to resolve corners cleanly). */
export function resolveWorldCollisions(
  pos: THREE.Vector3,
  entityRadius: number,
  colliders: WorldCollider[]
): void {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.kind === 'circle') {
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const minD = c.radius + entityRadius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD) {
          if (dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            const push = minD - d;
            pos.x += (dx / d) * push;
            pos.z += (dz / d) * push;
          } else {
            pos.x += minD;
          }
        }
      } else {
        // Transform position into box local space
        const rx = pos.x - c.cx;
        const rz = pos.z - c.cz;
        const lx = rx * c.cos - rz * c.sin;
        const lz = rx * c.sin + rz * c.cos;

        const clampedX = Math.max(-c.halfW, Math.min(c.halfW, lx));
        const clampedZ = Math.max(-c.halfD, Math.min(c.halfD, lz));

        const dx = lx - clampedX;
        const dz = lz - clampedZ;
        const dSq = dx * dx + dz * dz;

        if (dSq < entityRadius * entityRadius) {
          let pushLX = 0;
          let pushLZ = 0;
          if (dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            const push = entityRadius - d;
            pushLX = (dx / d) * push;
            pushLZ = (dz / d) * push;
          } else {
            // Inside box interior — push out along shallowest axis
            const penX = c.halfW - Math.abs(lx);
            const penZ = c.halfD - Math.abs(lz);
            if (penX < penZ) {
              pushLX = (lx >= 0 ? 1 : -1) * (penX + entityRadius);
            } else {
              pushLZ = (lz >= 0 ? 1 : -1) * (penZ + entityRadius);
            }
          }
          // Transform push back into world space (inverse rotation: cos, -sin)
          pos.x += pushLX * c.cos + pushLZ * c.sin;
          pos.z += -pushLX * c.sin + pushLZ * c.cos;
        }
      }
    }
  }
}
