import * as THREE from 'three';
import type { PetDef } from '../types';
import { toonMat } from './CharacterBuilder';

export interface PetRig {
  root: THREE.Group;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  tail?: THREE.Object3D;
  halo?: THREE.Object3D;
}

export function buildPetMesh(def: PetDef): PetRig {
  const root = new THREE.Group();
  const bodyMat = toonMat(def.primaryColor, def.rarity === 'legendary' ? def.accentColor : undefined, def.rarity === 'legendary' ? 0.25 : 0);
  const accMat = toonMat(def.accentColor, def.rarity === 'epic' || def.rarity === 'legendary' ? def.accentColor : undefined, 0.28);
  const eyeMat = new THREE.MeshBasicMaterial({ color: def.id === 'pet_cat' ? '#38bdf8' : '#fef08a' });

  const rig: PetRig = { root };

  if (def.id === 'pet_eagle' || def.id === 'pet_owl' || def.id === 'pet_dragon') {
    const isDragon = def.id === 'pet_dragon';
    const isOwl = def.id === 'pet_owl';
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(isOwl ? 0.68 : 0.56, isOwl ? 0.72 : 0.52, isDragon ? 0.88 : 0.64),
      bodyMat
    );
    root.add(body);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(isOwl ? 0.62 : 0.48, isOwl ? 0.52 : 0.44, 0.46),
      isDragon ? bodyMat : isOwl ? bodyMat : accMat
    );
    head.position.set(0, isOwl ? 0.44 : 0.28, isDragon ? 0.48 : 0.3);
    root.add(head);

    // Beak or snout/horns
    if (isDragon) {
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 4), accMat);
        horn.position.set(s * 0.16, 0.62, 0.42);
        horn.rotation.x = -0.35;
        root.add(horn);
      }
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 6, 18), new THREE.MeshBasicMaterial({ color: '#fde047' }));
      halo.position.set(0, 0.82, 0);
      halo.rotation.x = Math.PI * 0.5;
      root.add(halo);
      rig.halo = halo;
    } else {
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 4), toonMat('#f59e0b'));
      beak.rotation.x = Math.PI * 0.5;
      beak.position.set(0, isOwl ? 0.36 : 0.24, isOwl ? 0.58 : 0.56);
      root.add(beak);
    }

    // Eyes
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.06), eyeMat);
      eye.position.set(s * 0.15, isOwl ? 0.46 : 0.32, isDragon ? 0.7 : 0.52);
      root.add(eye);
    }

    // Flapping wings
    const leftWing = new THREE.Group();
    leftWing.position.set(-0.28, 0.12, 0);
    const rightWing = new THREE.Group();
    rightWing.position.set(0.28, 0.12, 0);
    const wGeo = new THREE.BoxGeometry(isDragon ? 0.85 : 0.72, 0.09, isDragon ? 0.46 : 0.38);
    const lw = new THREE.Mesh(wGeo, accMat);
    lw.position.x = isDragon ? -0.42 : -0.36;
    const rw = lw.clone();
    rw.position.x = isDragon ? 0.42 : 0.36;
    leftWing.add(lw);
    rightWing.add(rw);
    root.add(leftWing, rightWing);
    rig.leftWing = leftWing;
    rig.rightWing = rightWing;
  } else if (def.id === 'pet_tortoise') {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.56, 0.44, 8), bodyMat);
    shell.position.y = 0.08;
    const dome = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), accMat);
    dome.position.y = 0.24;
    dome.scale.set(1.1, 0.65, 1.25);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.34), accMat);
    head.position.set(0, 0.05, 0.56);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), eyeMat);
      eye.position.set(s * 0.1, 0.1, 0.72);
      root.add(eye);
    }
    root.add(shell, dome, head);
  } else if (def.id === 'pet_chameleon') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.72), bodyMat);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.42), accMat);
    head.position.set(0, 0.16, 0.42);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 4), accMat);
    crest.position.set(0, 0.42, 0.28);
    crest.rotation.x = -0.35;
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), toonMat('#fde047'));
      eye.position.set(s * 0.22, 0.2, 0.48);
      root.add(eye);
    }
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 6, 12, Math.PI * 1.4), accMat);
    tail.position.set(0, 0.06, -0.46);
    tail.rotation.y = Math.PI * 0.5;
    root.add(body, head, crest, tail);
    rig.tail = tail;
  } else {
    // Cat / Fox / Wolf
    const scale = def.id === 'pet_wolf' ? 1.18 : 1.0;
    root.scale.setScalar(scale);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.44, 0.74), bodyMat);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.46), bodyMat);
    head.position.set(0, 0.28, 0.38);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), accMat);
      ear.position.set(s * 0.16, 0.56, 0.36);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.05), eyeMat);
      eye.position.set(s * 0.14, 0.3, 0.61);
      root.add(ear, eye);
    }
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.22), accMat);
    snout.position.set(0, 0.2, 0.66);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.55), accMat);
    tail.position.set(0, 0.22, -0.52);
    tail.rotation.x = 0.55;
    root.add(body, head, snout, tail);
    rig.tail = tail;
  }

  return rig;
}

export function updatePetRig(rig: PetRig, time: number): void {
  if (rig.leftWing && rig.rightWing) {
    const flap = Math.sin(time * 9.5) * 0.52;
    rig.leftWing.rotation.z = flap;
    rig.rightWing.rotation.z = -flap;
  }
  if (rig.tail) {
    rig.tail.rotation.y = Math.sin(time * 6.5) * 0.35;
  }
  if (rig.halo) {
    rig.halo.rotation.z = time * 2.8;
  }
}
