export type Indoor3DPoint = {
  id: string;
  floor: number;
  x: number;
  y: number;
  label?: string;
  isDoor?: boolean;
  connector?: 'lift' | 'stairs';
};

export type Indoor3DLink = {
  from: string;
  to: string;
  kind: 'walk' | 'lift' | 'stairs';
};

export type Indoor3DLeg = {
  from: { id: string; floor: number; x: number; y: number };
  to: { id: string; floor: number; x: number; y: number };
  kind: 'walk' | 'lift' | 'stairs';
};

export type Indoor3DStep = {
  floor: number;
  x: number;
  y: number;
  first: number;
  legCount: number;
  kind: 'start' | 'walk' | 'left' | 'right' | 'lift' | 'stairs' | 'target';
  toFloor?: number;
};

export type Indoor3DSceneData = {
  floors: number[];
  floorLabels: Record<string, string>;
  points: Indoor3DPoint[];
  links: Indoor3DLink[];
  legs: Indoor3DLeg[];
  steps: Indoor3DStep[];
  startId: string;
  targetId: string;
  targetLabel: string;
  demo: boolean;
  initialStep: number;
  initialFloor: number;
};

function safeJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

export function indoor3DMapHtml(data: Indoor3DSceneData) {
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden;
    background: linear-gradient(180deg, #dce6f7 0%, #edf1fb 58%, #f6f3fc 100%);
    font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  }
  #canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
  #canvas:active { cursor: grabbing; }
  #labels { position: fixed; inset: 0; pointer-events: none; overflow: hidden; }
  .lbl {
    position: absolute; transform: translate(-50%, -100%);
    padding: 3px 7px; border-radius: 8px; font-size: 10.5px; font-weight: 700;
    white-space: nowrap; background: rgba(255,255,255,0.94); color: #1e293b;
    border: 1px solid rgba(51,65,85,0.16); box-shadow: 0 3px 8px rgba(15,23,42,0.15);
    transition: opacity 0.2s;
  }
  .lbl::after {
    content: ''; position: absolute; left: 50%; top: 100%;
    transform: translateX(-50%); border: 4px solid transparent; border-top-color: rgba(255,255,255,0.94);
  }
  .lbl.start { background: #15803d; color: #fff; border-color: #bbf7d0; }
  .lbl.start::after { border-top-color: #15803d; }
  .lbl.target { background: #e11d48; color: #fff; border-color: #fecdd3; font-size: 11px; padding: 4px 8px; }
  .lbl.target::after { border-top-color: #e11d48; }
  .lbl.conn { background: #5935c7; color: #fff; border-color: #ddd6fe; }
  .lbl.conn::after { border-top-color: #5935c7; }
  .lbl.floorTag { background: #1e293b; color: #f8fafc; border-color: #475569; font-size: 10px; letter-spacing: 0.2px; }
  .lbl.floorTag::after { display: none; }
  .lbl.dim { opacity: 0; }
  #status {
    position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
    background: #fff; color: #1e293b; padding: 10px 14px; border-radius: 12px;
    font-size: 13px; font-weight: 600; box-shadow: 0 4px 16px rgba(15,23,42,0.14);
    text-align: center; max-width: 82%;
  }
  #status[hidden] { display: none; }
</style>
<script src="https://unpkg.com/three@0.147.0/build/three.min.js"></script>
</head>
<body>
<canvas id="canvas"></canvas>
<div id="labels"></div>
<div id="status">3D hastane modeli yükleniyor…</div>
<script>
(function () {
  const DATA = ${safeJson(data)};
  const statusEl = document.getElementById('status');
  const labelsEl = document.getElementById('labels');
  const canvas = document.getElementById('canvas');

  if (typeof THREE === 'undefined') {
    statusEl.textContent = '3D görünüm yüklenemedi. Sağ üstten 2D görünüme geçebilirsin.';
    return;
  }
  statusEl.hidden = true;

  const xs = DATA.points.map(p => p.x);
  const ys = DATA.points.map(p => p.y);
  const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 180;
  const cy = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 140;
  const SCALE = 0.068;
  const FLOOR_GAP = 5.4;
  const WALL_H = 2.05;
  const sortedFloors = [...new Set(DATA.floors)].sort((a, b) => a - b);
  const floorIndex = new Map(sortedFloors.map((f, i) => [f, i]));

  function toVec(x, y, floor, liftY = 0) {
    const fi = floorIndex.get(floor) ?? 0;
    return new THREE.Vector3((x - cx) * SCALE, fi * FLOOR_GAP + liftY, (y - cy) * SCALE);
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.2, 260);

  const hemi = new THREE.HemisphereLight(0xf8fbff, 0x94a3b8, 0.78);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff7ed, 0.95);
  sun.position.set(18, 32, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0008;
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 90;
  const sc = 22;
  sun.shadow.camera.left = -sc; sun.shadow.camera.right = sc;
  sun.shadow.camera.top = sc; sun.shadow.camera.bottom = -sc;
  scene.add(sun);

  const rimLight = new THREE.DirectionalLight(0xa5b4fc, 0.42);
  rimLight.position.set(-20, 14, -18);
  scene.add(rimLight);

  const floorMaterials = new Map();
  function trackMat(floor, mat, baseOpacity = 1) {
    if (!floorMaterials.has(floor)) floorMaterials.set(floor, []);
    floorMaterials.get(floor).push({ mat, baseOpacity });
    return mat;
  }

  const pointMap = new Map(DATA.points.map(p => [p.id, p]));
  const usedConnectors = new Set();
  for (const leg of DATA.legs) {
    if (leg.kind !== 'walk') {
      usedConnectors.add(leg.from.id);
      usedConnectors.add(leg.to.id);
    }
  }

  const minX = (Math.min(...xs) - cx) * SCALE - 2.3;
  const maxX = (Math.max(...xs) - cx) * SCALE + 2.3;
  const minZ = (Math.min(...ys) - cy) * SCALE - 3.6;
  const maxZ = (Math.max(...ys) - cy) * SCALE + 2.2;
  const slabW = Math.max(22, maxX - minX);
  const slabD = Math.max(16, maxZ - minZ);
  const slabCx = (minX + maxX) / 2;
  const slabCz = (minZ + maxZ) / 2;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(slabW * 2.2, slabD * 2.2),
    new THREE.ShadowMaterial({ opacity: 0.14 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(slabCx, -1.1, slabCz);
  ground.receiveShadow = true;
  scene.add(ground);

  const labelItems = [];
  function addLabel(text, pos, floor, cls, alwaysVisible = false) {
    const el = document.createElement('div');
    el.className = 'lbl ' + (cls || '');
    el.textContent = text;
    labelsEl.appendChild(el);
    labelItems.push({ el, pos, floor, alwaysVisible });
  }

  for (const floor of sortedFloors) {
    const group = new THREE.Group();
    const y0 = (floorIndex.get(floor) ?? 0) * FLOOR_GAP;

    const slabEdgeMat = trackMat(floor, new THREE.MeshStandardMaterial({
      color: 0x334155, roughness: 0.72, metalness: 0.08, transparent: true, opacity: 1
    }), 1);
    const slabTopMat = trackMat(floor, new THREE.MeshStandardMaterial({
      color: 0xf8fafc, roughness: 0.88, metalness: 0.02, transparent: true, opacity: 1
    }), 1);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slabW, 0.42, slabD), [
      slabEdgeMat, slabEdgeMat, slabTopMat, slabEdgeMat, slabEdgeMat, slabEdgeMat
    ]);
    slab.position.set(slabCx, y0 - 0.21, slabCz);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    const gridMat = trackMat(floor, new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65 }), 0.65);
    const gridGeo = new THREE.BufferGeometry();
    const gVerts = [];
    for (let gx = slabCx - slabW / 2 + 1.5; gx < slabCx + slabW / 2; gx += 1.8) {
      gVerts.push(gx, y0 + 0.015, slabCz - slabD / 2 + 0.3, gx, y0 + 0.015, slabCz + slabD / 2 - 0.3);
    }
    for (let gz = slabCz - slabD / 2 + 1.5; gz < slabCz + slabD / 2; gz += 1.8) {
      gVerts.push(slabCx - slabW / 2 + 0.3, y0 + 0.015, gz, slabCx + slabW / 2 - 0.3, y0 + 0.015, gz);
    }
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gVerts, 3));
    group.add(new THREE.LineSegments(gridGeo, gridMat));

    const extWallMat = trackMat(floor, new THREE.MeshStandardMaterial({
      color: 0xe2e8f0, roughness: 0.65, metalness: 0.04, transparent: true, opacity: 0.96
    }), 0.96);
    const capMat = trackMat(floor, new THREE.MeshStandardMaterial({
      color: 0x64748b, roughness: 0.5, metalness: 0.1, transparent: true, opacity: 0.96
    }), 0.96);

    function addWall(w, h, d, wx, wy, wz, mat = extWallMat, withCap = true) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(wx, wy, wz);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      if (withCap) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.08, d + 0.03), capMat);
        cap.position.set(wx, wy + h / 2 + 0.04, wz);
        group.add(cap);
      }
    }

    const wallT = 0.24;
    addWall(slabW, WALL_H + 0.25, wallT, slabCx, y0 + (WALL_H + 0.25) / 2, slabCz - slabD / 2 + wallT / 2);
    addWall(wallT, WALL_H * 0.72, slabD, slabCx - slabW / 2 + wallT / 2, y0 + (WALL_H * 0.72) / 2, slabCz);
    addWall(wallT, WALL_H * 0.72, slabD, slabCx + slabW / 2 - wallT / 2, y0 + (WALL_H * 0.72) / 2, slabCz);

    const pillarMat = trackMat(floor, new THREE.MeshStandardMaterial({
      color: 0x94a3b8, roughness: 0.5, metalness: 0.12, transparent: true, opacity: 0.95
    }), 0.95);
    for (const px of [slabCx - slabW / 2 + 0.32, slabCx + slabW / 2 - 0.32]) {
      for (const pz of [slabCz - slabD / 2 + 0.32, slabCz + slabD / 2 - 0.32]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, WALL_H + 0.35, 0.42), pillarMat);
        col.position.set(px, y0 + (WALL_H + 0.35) / 2, pz);
        col.castShadow = true;
        group.add(col);
      }
    }

    if (DATA.demo) {
      const floorDoors = DATA.points.filter(p => p.floor === floor && p.isDoor);
      const blocks = [
        { x1: 16, x2: 164, y1: 30, y2: 74, tint: 0xede9fe, accent: 0x7c3aed },
        { x1: 196, x2: 344, y1: 30, y2: 74, tint: 0xe0e7ff, accent: 0x4f46e5 }
      ];
      const glassMat = trackMat(floor, new THREE.MeshStandardMaterial({
        color: 0x93c5fd, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.36
      }), 0.36);
      const roomWallMat = trackMat(floor, new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.65, transparent: true, opacity: 0.96
      }), 0.96);

      for (const b of blocks) {
        const bx1 = (b.x1 - cx) * SCALE;
        const bx2 = (b.x2 - cx) * SCALE;
        const bz1 = (b.y1 - cy) * SCALE;
        const bz2 = (b.y2 - cy) * SCALE;
        const bw = bx2 - bx1;
        const bd = bz2 - bz1;
        const bCx = (bx1 + bx2) / 2;
        const bCz = (bz1 + bz2) / 2;

        const floorMat = trackMat(floor, new THREE.MeshStandardMaterial({
          color: b.tint, roughness: 0.85, transparent: true, opacity: 0.95
        }), 0.95);
        const rf = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.06, bd), floorMat);
        rf.position.set(bCx, y0 + 0.03, bCz);
        rf.receiveShadow = true;
        group.add(rf);

        addWall(bw, WALL_H, 0.16, bCx, y0 + WALL_H / 2, bz1 + 0.08, roomWallMat);
        addWall(0.16, WALL_H, bd, bx1 + 0.08, y0 + WALL_H / 2, bCz, roomWallMat);
        addWall(0.16, WALL_H, bd, bx2 - 0.08, y0 + WALL_H / 2, bCz, roomWallMat);

        const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.3, WALL_H * 0.62, 0.08), glassMat);
        frontGlass.position.set(bCx, y0 + WALL_H * 0.42, bz2 - 0.06);
        group.add(frontGlass);
        const headerMat = trackMat(floor, new THREE.MeshStandardMaterial({
          color: b.accent, roughness: 0.45, transparent: true, opacity: 0.9
        }), 0.9);
        const header = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.06, 0.22, 0.2), headerMat);
        header.position.set(bCx, y0 + WALL_H - 0.08, bz2 - 0.04);
        header.castShadow = true;
        group.add(header);

        for (let r = 1; r < 4; r++) {
          const rx = bx1 + (bw * r) / 4;
          addWall(0.12, WALL_H * 0.86, bd - 0.2, rx, y0 + (WALL_H * 0.86) / 2, bCz, roomWallMat, false);
        }

        const targetInBlock = floorDoors.find(d => d.id === DATA.targetId && d.x >= b.x1 && d.x <= b.x2);
        if (targetInBlock) {
          const tx = (targetInBlock.x - cx) * SCALE;
          const roomW = bw / 4;
          const clampedTx = Math.max(bx1 + roomW / 2, Math.min(bx2 - roomW / 2, tx));
          const glowFloor = trackMat(floor, new THREE.MeshStandardMaterial({
            color: 0xfda4af, emissive: 0xe11d48, emissiveIntensity: 0.28, roughness: 0.5, transparent: true, opacity: 0.95
          }), 0.95);
          const hl = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.14, 0.12, bd - 0.14), glowFloor);
          hl.position.set(clampedTx, y0 + 0.07, bCz);
          group.add(hl);
        }
      }
    }

    const corrMat = trackMat(floor, new THREE.MeshStandardMaterial({
      color: 0xdbe3f0, roughness: 0.85, transparent: true, opacity: 0.98
    }), 0.98);
    const doorCorrMat = trackMat(floor, new THREE.MeshStandardMaterial({
      color: 0xe9eef7, roughness: 0.88, transparent: true, opacity: 0.95
    }), 0.95);

    for (const link of DATA.links) {
      if (link.kind !== 'walk') continue;
      const a = pointMap.get(link.from);
      const b = pointMap.get(link.to);
      if (!a || !b || a.floor !== floor || b.floor !== floor) continue;
      const va = toVec(a.x, a.y, floor, 0.04);
      const vb = toVec(b.x, b.y, floor, 0.04);
      const len = va.distanceTo(vb);
      if (len < 0.01) continue;
      const isDoor = a.isDoor || b.isDoor;
      const w = isDoor ? 0.58 : 1.55;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(len + w * 0.45, 0.07, w), isDoor ? doorCorrMat : corrMat);
      seg.position.copy(va).add(vb).multiplyScalar(0.5);
      seg.rotation.y = -Math.atan2(vb.z - va.z, vb.x - va.x);
      seg.receiveShadow = true;
      group.add(seg);
    }

    for (const p of DATA.points) {
      if (p.floor !== floor) continue;
      const pos = toVec(p.x, p.y, floor, 0);

      if (floor === 0 && !p.isDoor && !p.connector && p.label) {
        const isStart = p.id === DATA.startId;
        const archMat = trackMat(floor, new THREE.MeshStandardMaterial({
          color: isStart ? 0x16a34a : 0x64748b, roughness: 0.4, metalness: 0.15, transparent: true, opacity: 0.95
        }), 0.95);
        const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.55, 0.18), archMat);
        leftP.position.set(pos.x - 0.75, y0 + 0.78, pos.z + 0.35);
        const rightP = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.55, 0.18), archMat);
        rightP.position.set(pos.x + 0.75, y0 + 0.78, pos.z + 0.35);
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.95), archMat);
        canopy.position.set(pos.x, y0 + 1.62, pos.z + 0.35);
        canopy.castShadow = true;
        group.add(leftP, rightP, canopy);
      }

      if (p.connector) {
        const used = usedConnectors.has(p.id);
        if (p.connector === 'lift') {
          const frameMat = trackMat(floor, new THREE.MeshStandardMaterial({
            color: used ? 0x4c1d95 : 0x475569, roughness: 0.35, metalness: 0.35, transparent: true, opacity: 0.95
          }), 0.95);
          const cabGlass = trackMat(floor, new THREE.MeshStandardMaterial({
            color: used ? 0x8b5cf6 : 0x94a3b8, emissive: used ? 0x5935c7 : 0x000000, emissiveIntensity: used ? 0.35 : 0,
            roughness: 0.15, metalness: 0.1, transparent: true, opacity: used ? 0.55 : 0.32
          }), used ? 0.55 : 0.32);
          const cab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.0, 1.35), cabGlass);
          cab.position.set(pos.x, y0 + 1.0, pos.z);
          group.add(cab);
          const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 1.48), frameMat);
          roof.position.set(pos.x, y0 + 2.05, pos.z);
          roof.castShadow = true;
          group.add(roof);
          for (const dx of [-0.66, 0.66]) {
            for (const dz of [-0.66, 0.66]) {
              const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 0.1), frameMat);
              post.position.set(pos.x + dx, y0 + 1.0, pos.z + dz);
              group.add(post);
            }
          }
        } else {
          const stairMat = trackMat(floor, new THREE.MeshStandardMaterial({
            color: used ? 0x6d28d9 : 0x64748b, roughness: 0.55, transparent: true, opacity: 0.95
          }), 0.95);
          for (let s = 0; s < 6; s++) {
            const sh = 0.24 * (s + 1);
            const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, sh, 0.24), stairMat);
            stepMesh.position.set(pos.x, y0 + sh / 2, pos.z - 0.6 + s * 0.24);
            stepMesh.castShadow = true;
            group.add(stepMesh);
          }
        }
      }
    }

    const fName = DATA.floorLabels[String(floor)] || (floor === 0 ? 'Zemin kat' : floor + '. kat');
    addLabel(fName, new THREE.Vector3(slabCx - slabW / 2 + 0.8, y0 + 0.55, slabCz + slabD / 2 - 0.2), floor, 'floorTag', true);

    scene.add(group);
  }

  const shaftDone = new Set();
  for (const link of DATA.links) {
    if (link.kind === 'walk') continue;
    const a = pointMap.get(link.from);
    const b = pointMap.get(link.to);
    if (!a || !b) continue;
    const key = [a.x, a.y, link.kind, Math.min(a.floor, b.floor), Math.max(a.floor, b.floor)].join(':');
    if (shaftDone.has(key)) continue;
    shaftDone.add(key);
    const va = toVec(a.x, a.y, a.floor, 0);
    const vb = toVec(b.x, b.y, b.floor, 0);
    const h = Math.abs(vb.y - va.y);
    if (h < 0.1) continue;
    const used = usedConnectors.has(a.id) && usedConnectors.has(b.id);
    const shaftMat = new THREE.MeshStandardMaterial({
      color: used ? 0x7c3aed : 0x94a3b8,
      transparent: true,
      opacity: used ? 0.22 : 0.08,
      roughness: 0.2
    });
    const sw = link.kind === 'lift' ? 1.42 : 1.18;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(sw, h, sw), shaftMat);
    shaft.position.set(va.x, (va.y + vb.y) / 2, va.z);
    scene.add(shaft);
    const shaftEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(shaft.geometry),
      new THREE.LineBasicMaterial({ color: used ? 0x5935c7 : 0x94a3b8, transparent: true, opacity: used ? 0.55 : 0.25 })
    );
    shaftEdges.position.copy(shaft.position);
    scene.add(shaftEdges);
  }

  const legArrows = [];
  const staticConeGeo = new THREE.ConeGeometry(0.24, 0.52, 3);
  staticConeGeo.rotateX(Math.PI / 2);
  const matConeUpcoming = new THREE.MeshStandardMaterial({
    color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.25, roughness: 0.35, transparent: true, opacity: 0.65
  });
  const matConeDone = new THREE.MeshStandardMaterial({
    color: 0x86efac, roughness: 0.5, transparent: true, opacity: 0.28
  });

  const legVecs = DATA.legs.map(leg => ({
    a: toVec(leg.from.x, leg.from.y, leg.from.floor, 0.32),
    b: toVec(leg.to.x, leg.to.y, leg.to.floor, 0.32),
    leg
  }));

  for (let i = 0; i < legVecs.length; i++) {
    const { a, b } = legVecs[i];
    const len = a.distanceTo(b);
    const count = Math.max(1, Math.floor(len / 1.45));
    const meshes = [];
    for (let c = 0; c < count; c++) {
      const k = (c + 0.5) / count;
      const cone = new THREE.Mesh(staticConeGeo, matConeUpcoming);
      cone.position.lerpVectors(a, b, k);
      cone.lookAt(b);
      scene.add(cone);
      meshes.push(cone);
    }
    legArrows.push({ meshes, a, b, leg: legVecs[i].leg });
  }

  const arrowGroup = new THREE.Group();
  const arrows = [];
  const arrowGeo = new THREE.ConeGeometry(0.32, 0.68, 3);
  arrowGeo.rotateX(Math.PI / 2);
  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.65, roughness: 0.22
  });
  for (let i = 0; i < 6; i++) {
    const cone = new THREE.Mesh(arrowGeo, arrowMat);
    cone.visible = false;
    cone.castShadow = true;
    arrowGroup.add(cone);
    arrows.push(cone);
  }
  scene.add(arrowGroup);

  const startPt = pointMap.get(DATA.startId);
  if (startPt) {
    const sp = toVec(startPt.x, startPt.y, startPt.floor, 0.08);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.72, 28), new THREE.MeshBasicMaterial({ color: 0x16a34a, side: THREE.DoubleSide, transparent: true, opacity: 0.48 }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.copy(sp);
    scene.add(halo);
  }

  let targetPin = null;
  let targetBaseY = 0;
  const targetPt = pointMap.get(DATA.targetId);
  if (targetPt) {
    const tp = toVec(targetPt.x, targetPt.y, targetPt.floor, 0.2);
    targetPin = new THREE.Group();
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x9f1239, emissiveIntensity: 0.35, roughness: 0.25 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.98, 18), pinMat);
    cone.rotation.x = Math.PI;
    cone.position.y = 0.72;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 20, 20), pinMat);
    head.position.y = 1.42;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    core.position.set(0, 1.42, 0.36);
    targetPin.add(cone, head, core);
    targetPin.position.set(tp.x, tp.y, tp.z);
    targetBaseY = tp.y;
    scene.add(targetPin);
  }

  function createAvatar() {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const matSkin = new THREE.MeshStandardMaterial({ color: 0xfbd3b6, roughness: 0.6 });
    const matHair = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const matJacket = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 });
    const matPants = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const matShoe = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.66, 0.3), matJacket);
    torso.position.y = 1.02;
    torso.castShadow = true;
    body.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), matSkin);
    head.position.y = 1.56;
    head.castShadow = true;
    body.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), matHair);
    hair.position.set(0, 1.59, -0.02);
    body.add(hair);

    const eyeGeo = new THREE.SphereGeometry(0.032, 8, 8);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.08, 1.56, 0.21);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.08, 1.56, 0.21);
    body.add(eyeL, eyeR);

    function makeLimb(w, h, d, mat, shoe) {
      const pivot = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.y = -h / 2;
      mesh.castShadow = true;
      pivot.add(mesh);
      if (shoe) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.1, d + 0.08), matShoe);
        s.position.set(0, -h + 0.05, 0.04);
        pivot.add(s);
      }
      return pivot;
    }

    const legL = makeLimb(0.18, 0.66, 0.2, matPants, true);
    legL.position.set(-0.14, 0.68, 0);
    const legR = makeLimb(0.18, 0.66, 0.2, matPants, true);
    legR.position.set(0.14, 0.68, 0);
    body.add(legL, legR);

    const armL = makeLimb(0.14, 0.54, 0.16, matJacket, false);
    armL.position.set(-0.34, 1.3, 0);
    const armR = makeLimb(0.14, 0.54, 0.16, matJacket, false);
    armR.position.set(0.34, 1.3, 0);
    body.add(armL, armR);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.6, 28),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    root.add(ring);

    const dirTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.34, 3),
      new THREE.MeshBasicMaterial({ color: 0x16a34a })
    );
    dirTip.rotation.x = Math.PI / 2;
    dirTip.position.set(0, 0.1, 0.72);
    root.add(dirTip);

    return { root, body, legL, legR, armL, armR, ring };
  }

  const avatar = createAvatar();
  scene.add(avatar.root);

  for (const p of DATA.points) {
    if (!p.label) continue;
    if (p.id === DATA.targetId) {
      addLabel(DATA.targetLabel || p.label, toVec(p.x, p.y, p.floor, 2.55), p.floor, 'target');
    } else if (p.id === DATA.startId) {
      addLabel(p.label, toVec(p.x, p.y, p.floor, 2.15), p.floor, 'start');
    } else if (p.connector && usedConnectors.has(p.id)) {
      addLabel(p.label, toVec(p.x, p.y, p.floor, 2.45), p.floor, 'conn');
    }
  }

  function shortestAngleDiff(from, to) {
    let diff = (to - from) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  function getStepDirection(stepIdx) {
    const step = DATA.steps[stepIdx] || DATA.steps[0];
    if (!step) return new THREE.Vector3(0, 0, -1);

    const pickHorizontal = (leg) => {
      if (!leg || leg.kind !== 'walk') return null;
      const a = toVec(leg.from.x, leg.from.y, leg.from.floor, 0);
      const b = toVec(leg.to.x, leg.to.y, leg.to.floor, 0);
      const v = b.sub(a);
      v.y = 0;
      return v.lengthSq() > 0.0001 ? v.normalize() : null;
    };

    for (let i = step.first; i < step.first + step.legCount && i < DATA.legs.length; i++) {
      const d = pickHorizontal(DATA.legs[i]);
      if (d) return d;
    }
    for (let i = step.first; i < DATA.legs.length; i++) {
      const d = pickHorizontal(DATA.legs[i]);
      if (d) return d;
    }
    for (let i = Math.min(DATA.legs.length - 1, step.first - 1); i >= 0; i--) {
      const d = pickHorizontal(DATA.legs[i]);
      if (d) return d;
    }
    return new THREE.Vector3(0, 0, -1);
  }

  const nav = {
    pos: new THREE.Vector3(),
    yaw: Math.PI,
    goalYaw: Math.PI,
    walkWaypoints: [],
    walkSegs: [],
    walkTotal: 0,
    walkDist: 0,
    walking: false,
    stepIdx: -1
  };

  function buildWalkPath(fromIdx, toIdx) {
    const fromStep = DATA.steps[fromIdx];
    const toStep = DATA.steps[toIdx];
    if (!fromStep || !toStep) return [];
    const pts = [];
    if (toIdx > fromIdx) {
      const startLeg = fromStep.first;
      const endLeg = toStep.first;
      if (endLeg > startLeg) {
        pts.push(toVec(DATA.legs[startLeg].from.x, DATA.legs[startLeg].from.y, DATA.legs[startLeg].from.floor, 0));
        for (let i = startLeg; i < endLeg && i < DATA.legs.length; i++) {
          const l = DATA.legs[i];
          pts.push(toVec(l.to.x, l.to.y, l.to.floor, 0));
        }
      }
    } else if (toIdx < fromIdx) {
      const startLeg = fromStep.first;
      const endLeg = toStep.first;
      if (startLeg > endLeg) {
        const last = Math.min(startLeg - 1, DATA.legs.length - 1);
        pts.push(toVec(DATA.legs[last].to.x, DATA.legs[last].to.y, DATA.legs[last].to.floor, 0));
        for (let i = last; i >= endLeg; i--) {
          const l = DATA.legs[i];
          pts.push(toVec(l.from.x, l.from.y, l.from.floor, 0));
        }
      }
    }
    if (!pts.length) {
      pts.push(nav.pos.clone(), toVec(toStep.x, toStep.y, toStep.floor, 0));
    }
    return pts;
  }

  const cam = {
    theta: 0, phi: 1.12, radius: 13.5,
    target: new THREE.Vector3(0, 0, 0),
    goalTheta: 0, goalPhi: 1.12, goalRadius: 13.5,
    goalTarget: new THREE.Vector3(0, 0, 0),
    followCharacter: true,
    userRotated: false
  };

  function alignCameraBehind(pos, dir, step) {
    const desiredTheta = Math.atan2(-dir.x, -dir.z);
    cam.goalTheta = cam.theta + shortestAngleDiff(cam.theta, desiredTheta);
    const lookAhead = step && step.kind === 'target' ? 1.1 : 2.3;
    cam.goalTarget.set(pos.x + dir.x * lookAhead, pos.y + 1.05, pos.z + dir.z * lookAhead);
    cam.goalPhi = step && step.toFloor !== undefined ? 1.16 : 1.12;
    cam.goalRadius = step && step.toFloor !== undefined ? 15.5 : 12.2;
  }

  function focusOnStep(stepIdx, viewFloor, overview = false) {
    const step = DATA.steps[stepIdx] || DATA.steps[0];
    if (!step) return;
    cam.userRotated = false;
    if (overview) {
      cam.followCharacter = false;
      const midY = ((sortedFloors.length - 1) * FLOOR_GAP) / 2 + 0.8;
      cam.goalTarget.set(slabCx, midY, slabCz);
      cam.goalRadius = Math.max(24, sortedFloors.length * 6.8 + 13);
      cam.goalPhi = 1.12;
      return;
    }
    const f = viewFloor !== undefined ? viewFloor : step.floor;
    if (f !== step.floor) {
      cam.followCharacter = false;
      cam.goalTarget.set(slabCx, (floorIndex.get(f) ?? 0) * FLOOR_GAP + 0.8, slabCz);
      cam.goalRadius = 21.5;
      cam.goalPhi = 1.05;
      return;
    }
    cam.followCharacter = true;
    const dir = getStepDirection(stepIdx);
    const basePos = nav.walking ? nav.pos : toVec(step.x, step.y, step.floor, 0);
    alignCameraBehind(basePos, dir, step);
  }

  let activeStepIndex = DATA.initialStep;
  let activeFloor = DATA.initialFloor;
  let activePathPoints = [];

  function applyState(stepIdx, viewFloor, overview = false) {
    const clampedIdx = Math.max(0, Math.min(DATA.steps.length - 1, stepIdx));
    const stepChanged = clampedIdx !== nav.stepIdx;
    const prevIdx = nav.stepIdx;
    activeStepIndex = clampedIdx;
    const step = DATA.steps[activeStepIndex];
    activeFloor = viewFloor !== undefined ? viewFloor : step.floor;

    const dir = getStepDirection(activeStepIndex);
    const targetYaw = Math.atan2(dir.x, dir.z);
    if (prevIdx < 0) {
      nav.pos.copy(toVec(step.x, step.y, step.floor, 0));
      nav.yaw = targetYaw;
      nav.goalYaw = targetYaw;
      nav.walking = false;
      avatar.root.position.copy(nav.pos);
      avatar.root.rotation.y = nav.yaw;
    } else if (stepChanged) {
      const pts = buildWalkPath(prevIdx, activeStepIndex);
      const segs = [];
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        const len = pts[i - 1].distanceTo(pts[i]);
        if (len > 0.01) {
          segs.push({ a: pts[i - 1], b: pts[i], len, start: total });
          total += len;
        }
      }
      nav.walkWaypoints = pts;
      nav.walkSegs = segs;
      nav.walkTotal = total;
      nav.walkDist = 0;
      nav.walking = total > 0.05;
      nav.goalYaw = nav.yaw + shortestAngleDiff(nav.yaw, targetYaw);
    }
    nav.stepIdx = activeStepIndex;

    for (const [floor, list] of floorMaterials.entries()) {
      const isFocus = overview || floor === activeFloor || (step.toFloor !== undefined && (floor === step.floor || floor === step.toFloor));
      const factor = isFocus ? 1 : 0.24;
      for (const item of list) {
        item.mat.opacity = item.baseOpacity * factor;
        item.mat.depthWrite = isFocus;
      }
    }

    let animStart = step.first;
    let animCount = step.legCount;
    if (animCount === 0 && activeStepIndex === 0 && DATA.steps.length > 1) {
      animStart = DATA.steps[1].first;
      animCount = DATA.steps[1].legCount;
    }

    activePathPoints = [];
    for (let i = 0; i < legArrows.length; i++) {
      const item = legArrows[i];
      const isDone = i < step.first;
      const isCurrent = i >= animStart && i < animStart + animCount;
      for (const cone of item.meshes) {
        cone.visible = !isCurrent;
        cone.material = isDone ? matConeDone : matConeUpcoming;
      }
      if (isCurrent) {
        if (!activePathPoints.length) activePathPoints.push(item.a);
        activePathPoints.push(item.b);
      }
    }

    for (const item of labelItems) {
      const visible = item.alwaysVisible || overview || item.floor === activeFloor || (step.toFloor !== undefined && (item.floor === step.floor || item.floor === step.toFloor));
      item.el.classList.toggle('dim', !visible);
    }

    focusOnStep(activeStepIndex, activeFloor, overview);
  }

  const pointers = new Map();
  let lastDist = 0;

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  canvas.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      cam.userRotated = true;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      cam.goalTheta -= dx * 0.0085;
      cam.goalPhi = Math.max(0.32, Math.min(1.44, cam.goalPhi - dy * 0.0075));
    } else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastDist > 0 && dist > 0) {
        cam.goalRadius = Math.max(7, Math.min(40, cam.goalRadius * (lastDist / dist)));
      }
      lastDist = dist;
    }
  });
  function releasePointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastDist = 0;
  }
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    cam.goalRadius = Math.max(7, Math.min(40, cam.goalRadius * (e.deltaY > 0 ? 1.12 : 0.89)));
  }, { passive: false });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  function handleCommand(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'state') applyState(msg.stepIndex, msg.viewFloor, Boolean(msg.overview));
    else if (msg.type === 'zoom') cam.goalRadius = Math.max(7, Math.min(40, cam.goalRadius * msg.factor));
    else if (msg.type === 'focus') focusOnStep(activeStepIndex, activeFloor, false);
    else if (msg.type === 'overview') applyState(activeStepIndex, activeFloor, true);
  }
  window.__handleIndoor3D = handleCommand;
  window.addEventListener('message', e => {
    if (typeof e.data === 'string') {
      try { handleCommand(JSON.parse(e.data)); } catch (_) {}
    } else {
      handleCommand(e.data);
    }
  });

  applyState(DATA.initialStep, DATA.initialFloor, false);
  cam.theta = cam.goalTheta; cam.phi = cam.goalPhi; cam.radius = cam.goalRadius;
  cam.target.copy(cam.goalTarget);

  const proj = new THREE.Vector3();
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    const step = DATA.steps[activeStepIndex];
    if (nav.walking && nav.walkSegs.length) {
      const speed = Math.max(4.5, nav.walkTotal / 0.85);
      nav.walkDist = Math.min(nav.walkTotal, nav.walkDist + speed * dt);
      const seg = nav.walkSegs.find(s => nav.walkDist >= s.start && nav.walkDist <= s.start + s.len) || nav.walkSegs[nav.walkSegs.length - 1];
      const k = seg.len > 0 ? (nav.walkDist - seg.start) / seg.len : 1;
      nav.pos.lerpVectors(seg.a, seg.b, k);

      const moveVec = new THREE.Vector3().subVectors(seg.b, seg.a);
      const isHorizontal = Math.hypot(moveVec.x, moveVec.z) > 0.05;
      if (isHorizontal) {
        const moveYaw = Math.atan2(moveVec.x, moveVec.z);
        nav.goalYaw = nav.yaw + shortestAngleDiff(nav.yaw, moveYaw);
        if (cam.followCharacter && !cam.userRotated) {
          const horiz = new THREE.Vector3(moveVec.x, 0, moveVec.z).normalize();
          alignCameraBehind(nav.pos, horiz, step);
        }
      } else if (cam.followCharacter && !cam.userRotated) {
        cam.goalTarget.set(nav.pos.x, nav.pos.y + 1.05, nav.pos.z);
      }

      const swing = Math.sin(t * 15) * 0.65;
      avatar.legL.rotation.x = swing;
      avatar.legR.rotation.x = -swing;
      avatar.armL.rotation.x = -swing * 0.75;
      avatar.armR.rotation.x = swing * 0.75;
      avatar.body.position.y = Math.abs(Math.sin(t * 15)) * 0.07;

      if (nav.walkDist >= nav.walkTotal - 0.001) {
        nav.walking = false;
        const dir = getStepDirection(activeStepIndex);
        const endYaw = Math.atan2(dir.x, dir.z);
        nav.goalYaw = nav.yaw + shortestAngleDiff(nav.yaw, endYaw);
        if (cam.followCharacter && !cam.userRotated) {
          alignCameraBehind(nav.pos, dir, step);
        }
      }
    } else {
      avatar.legL.rotation.x *= 0.82;
      avatar.legR.rotation.x *= 0.82;
      avatar.armL.rotation.x *= 0.82;
      avatar.armR.rotation.x *= 0.82;
      avatar.body.position.y *= 0.82;
    }

    nav.yaw += (nav.goalYaw - nav.yaw) * 0.18;
    avatar.root.position.copy(nav.pos);
    avatar.root.rotation.y = nav.yaw;
    const pulse = 1 + Math.sin(t * 4) * 0.1;
    avatar.ring.scale.set(pulse, pulse, 1);

    const ease = 0.12;
    cam.theta += (cam.goalTheta - cam.theta) * ease;
    cam.phi += (cam.goalPhi - cam.phi) * ease;
    cam.radius += (cam.goalRadius - cam.radius) * ease;
    cam.target.lerp(cam.goalTarget, ease);

    camera.position.set(
      cam.target.x + cam.radius * Math.sin(cam.phi) * Math.sin(cam.theta),
      cam.target.y + cam.radius * Math.cos(cam.phi),
      cam.target.z + cam.radius * Math.sin(cam.phi) * Math.cos(cam.theta)
    );
    camera.lookAt(cam.target);

    if (targetPin) {
      targetPin.position.y = targetBaseY + Math.sin(t * 3.2) * 0.16;
      targetPin.rotation.y = t * 1.1;
    }

    if (activePathPoints.length >= 2) {
      let total = 0;
      const segs = [];
      for (let i = 1; i < activePathPoints.length; i++) {
        const len = activePathPoints[i - 1].distanceTo(activePathPoints[i]);
        segs.push({ a: activePathPoints[i - 1], b: activePathPoints[i], len, start: total });
        total += len;
      }
      for (let i = 0; i < arrows.length; i++) {
        const cone = arrows[i];
        if (total < 0.08) { cone.visible = false; continue; }
        cone.visible = true;
        const dist = ((t * 3.0 + (i / arrows.length) * total) % total);
        const seg = segs.find(s => dist >= s.start && dist <= s.start + s.len) || segs[segs.length - 1];
        const k = seg.len > 0 ? (dist - seg.start) / seg.len : 0;
        cone.position.lerpVectors(seg.a, seg.b, k);
        cone.lookAt(seg.b);
      }
    } else {
      for (const cone of arrows) cone.visible = false;
    }

    renderer.render(scene, camera);

    const w = window.innerWidth, h = window.innerHeight;
    for (const item of labelItems) {
      proj.copy(item.pos).project(camera);
      if (proj.z > 1) {
        item.el.style.display = 'none';
      } else {
        item.el.style.display = 'block';
        item.el.style.left = ((proj.x * 0.5 + 0.5) * w) + 'px';
        item.el.style.top = ((-proj.y * 0.5 + 0.5) * h) + 'px';
      }
    }
  }
  animate();
})();
</script>
</body>
</html>`;
}
