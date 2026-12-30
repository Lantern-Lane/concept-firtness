// Concept Fitness — Photorealistic Procedural 3D Dumbbell
// High-subdivision beveled geometry, MeshPhysicalMaterial PBR, optical glass transmission,
// RectAreaLight softboxes, PCFSoftShadowMap soft shadows, and dynamic BokehPass Depth of Field.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/OutputPass.js';

const _tmpVec = new THREE.Vector3();

function detectSoftwareWebGL() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

function easeOutCubic(t) {
  const k = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - k, 3);
}

function easeInOutCubic(t) {
  const k = Math.max(0, Math.min(1, t));
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ── Procedural PBR Textures (Albedo / Bump / Roughness) ────────
function createKnurlMaps(maxAniso) {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#2d2d2d';
  bCtx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  rCtx.fillStyle = '#686868';
  rCtx.fillRect(0, 0, size, size);

  const step = 16;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const grad = bCtx.createRadialGradient(
        x + step / 2, y + step / 2, 0.5,
        x + step / 2, y + step / 2, step * 0.62
      );
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, '#b8b8b8');
      grad.addColorStop(1, '#0d0d0d');
      bCtx.fillStyle = grad;
      bCtx.beginPath();
      bCtx.moveTo(x + step / 2, y);
      bCtx.lineTo(x + step, y + step / 2);
      bCtx.lineTo(x + step / 2, y + step);
      bCtx.lineTo(x, y + step / 2);
      bCtx.closePath();
      bCtx.fill();

      // Peaks are burnished smoother; valleys remain matte dark
      const rg = rCtx.createRadialGradient(
        x + step / 2, y + step / 2, 0.5,
        x + step / 2, y + step / 2, step * 0.6
      );
      rg.addColorStop(0, '#2e2e2e');
      rg.addColorStop(0.6, '#767676');
      rg.addColorStop(1, '#b8b8b8');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.moveTo(x + step / 2, y);
      rCtx.lineTo(x + step, y + step / 2);
      rCtx.lineTo(x + step / 2, y + step);
      rCtx.lineTo(x, y + step / 2);
      rCtx.closePath();
      rCtx.fill();
    }
  }

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(4, 3);
  bumpTex.anisotropy = maxAniso;

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(4, 3);
  roughTex.anisotropy = maxAniso;

  return { bumpTex, roughTex };
}

function createThreadTexture(maxAniso) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < 256; y += 6) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 6);
    grad.addColorStop(0, '#0a0a0a');
    grad.addColorStop(0.36, '#fafafa');
    grad.addColorStop(0.56, '#d4d4d4');
    grad.addColorStop(1, '#0e0e0e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 64, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 4.5);
  tex.anisotropy = maxAniso;
  return tex;
}

function createRubberMaps(maxAniso) {
  const size = 256;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');
  const rng = seededRand(1750);

  const img = bCtx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng() - 0.5) * 38;
    const fleck = rng() > 0.99 ? 44 : 0;
    const v = Math.max(8, Math.min(115, 42 + n + fleck));
    d[i] = v;
    d[i + 1] = v + 1;
    d[i + 2] = v - 1;
    d[i + 3] = 255;
  }
  bCtx.putImageData(img, 0, 0);

  const bumpTex = new THREE.CanvasTexture(bCanvas);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(3, 3);
  bumpTex.anisotropy = maxAniso;

  return { bumpTex };
}

function createBrushedMetalFaceTexture(maxAniso, labelText, subText) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const rng = seededRand(4674);

  ctx.fillStyle = '#141713';
  ctx.fillRect(0, 0, size, size);

  // Radial brushed specular wedges
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const l = 20 + Math.abs(Math.sin(a * 2)) * 28 + (rng() - 0.5) * 5;
    ctx.strokeStyle = `rgba(${l + 44}, ${l + 46}, ${l + 42}, 0.24)`;
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 260, cy + Math.sin(a) * 260);
    ctx.stroke();
  }

  // Fine concentric CNC lathe grooves
  for (let r = 40; r < 254; r += 2.2) {
    const shade = 18 + Math.sin(r * 0.58) * 7 + (r % 11 < 2 ? 10 : 0);
    ctx.strokeStyle = `rgb(${shade}, ${shade + 2}, ${shade - 1})`;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Surgical electric-lime anodized dial ring
  ctx.strokeStyle = '#c6ff00';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 222, 0, Math.PI * 2);
  ctx.stroke();

  // Machined degree tick marks
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const major = i % 4 === 0;
    const r1 = major ? 182 : 196;
    const r2 = 209;
    ctx.strokeStyle = major ? 'rgba(244,246,240,0.68)' : 'rgba(244,246,240,0.22)';
    ctx.lineWidth = major ? 2.4 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }

  if (labelText) {
    ctx.fillStyle = 'rgba(244, 246, 240, 0.94)';
    ctx.font = '700 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, cx, cy - 116);
  }
  if (subText) {
    ctx.fillStyle = 'rgba(198, 255, 0, 0.92)';
    ctx.font = '600 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(subText, cx, cy + 124);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBasaltFloorTexture(maxAniso) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = seededRand(9888);

  ctx.fillStyle = '#0f120e';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 220; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 16 + rng() * 72;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const v = rng() > 0.5 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.09)';
    g.addColorStop(0, v);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Subtle chamfered slab expansion joints
  ctx.strokeStyle = 'rgba(244, 246, 240, 0.065)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.44)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDustSpriteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(235, 245, 215, 0.92)');
  grad.addColorStop(0.32, 'rgba(198, 255, 0, 0.34)');
  grad.addColorStop(1, 'rgba(198, 255, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── Procedural Beveled Structural I-Beam Geometry ──────────────
function createBeveledIBeamGeometry(height, flangeW, flangeT, webT, length) {
  const hw = flangeW / 2;
  const hweb = webT / 2;
  const hh = height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, -hh + flangeT);
  shape.lineTo(hweb, -hh + flangeT);
  shape.lineTo(hweb, hh - flangeT);
  shape.lineTo(hw, hh - flangeT);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.lineTo(-hw, hh - flangeT);
  shape.lineTo(-hweb, hh - flangeT);
  shape.lineTo(-hweb, -hh + flangeT);
  shape.lineTo(-hw, -hh + flangeT);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

// ── Procedural Beveled Hex Lug Geometry ────────────────────────
function createBeveledLugGeometry(width, height, depth) {
  const hw = width / 2;
  const hh = height / 2;
  const shape = new THREE.Shape();
  const r = Math.min(hw, hh) * 0.35;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.lineTo(hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.lineTo(hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.lineTo(-hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.009,
    bevelSegments: 4,
    curveSegments: 6,
  });
  geo.center();
  return geo;
}

// ── Procedural Beveled Rounded Plinth Slab ─────────────────────
function createBeveledPlinthGeometry(w, d, h) {
  const hw = w / 2;
  const hd = d / 2;
  const r = Math.min(0.24, hw * 0.42, hd * 0.42);
  const bSize = Math.min(0.035, hw * 0.22, hd * 0.22);
  const bThick = Math.min(0.035, h * 0.35);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: bThick,
    bevelSize: bSize,
    bevelSegments: 5,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

// ── High-Subdivision Compound-Beveled Weight Plate ─────────────
function createPlateGroup({
  outerRadius,
  innerRadius,
  thickness,
  plateMat,
  chromeMat,
  titaniumMat,
  brassMat,
  limeMat,
  glassMat,
  faceMat,
  boltGeo,
  boltCount,
  dowelGeo,
  dowelCount,
  lugGeo,
  lugCount,
  includeAccentRing,
  includeGlassLens,
  isSoftwareGl,
}) {
  const group = new THREE.Group();
  const halfT = thickness / 2;
  const b1 = Math.min(0.022, thickness * 0.11);
  const b2 = Math.min(0.056, thickness * 0.26);
  const recessDepth = Math.min(0.034, thickness * 0.15);
  const rimInner = outerRadius - Math.max(0.118, outerRadius * 0.155);

  // Smooth compound double-bevel CNC cross-section (high subdivision: 72 radial segments)
  const pts = [
    new THREE.Vector2(innerRadius, -halfT + recessDepth),
    new THREE.Vector2(innerRadius + 0.075, -halfT + recessDepth),
    new THREE.Vector2(innerRadius + 0.095, -halfT + recessDepth * 1.18),
    new THREE.Vector2(rimInner - 0.022, -halfT + recessDepth * 1.18),
    new THREE.Vector2(rimInner + 0.018, -halfT + b1 * 0.4),
    new THREE.Vector2(rimInner + 0.045, -halfT),
    new THREE.Vector2(outerRadius - b2, -halfT),
    new THREE.Vector2(outerRadius - b1 * 0.7, -halfT + b1 * 0.65),
    new THREE.Vector2(outerRadius, -halfT + b2),
    new THREE.Vector2(outerRadius, halfT - b2),
    new THREE.Vector2(outerRadius - b1 * 0.7, halfT - b1 * 0.65),
    new THREE.Vector2(outerRadius - b2, halfT),
    new THREE.Vector2(rimInner + 0.045, halfT),
    new THREE.Vector2(rimInner + 0.018, halfT - b1 * 0.4),
    new THREE.Vector2(rimInner - 0.022, halfT - recessDepth * 1.18),
    new THREE.Vector2(innerRadius + 0.095, halfT - recessDepth * 1.18),
    new THREE.Vector2(innerRadius + 0.075, halfT - recessDepth),
    new THREE.Vector2(innerRadius, halfT - recessDepth),
    new THREE.Vector2(innerRadius, -halfT + recessDepth),
  ];

  const bodyGeo = new THREE.LatheGeometry(pts, 72);
  bodyGeo.rotateZ(Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, plateMat);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = !isSoftwareGl;
  group.add(bodyMesh);

  // Brushed stainless bore liner + stepped center bearing flange
  const boreGeo = new THREE.CylinderGeometry(
    innerRadius + 0.072,
    innerRadius + 0.072,
    thickness * 0.94,
    36,
    1,
    true
  );
  boreGeo.rotateZ(Math.PI / 2);
  group.add(new THREE.Mesh(boreGeo, chromeMat));

  const hubCollarGeo = new THREE.TorusGeometry(innerRadius + 0.088, 0.018, 16, 48);
  hubCollarGeo.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) {
    const collar = new THREE.Mesh(hubCollarGeo, titaniumMat);
    collar.position.x = s * (halfT - recessDepth * 0.94);
    group.add(collar);
  }

  // Beveled extruded radial bumper grip lugs
  if (lugCount > 0 && lugGeo) {
    const lugInst = new THREE.InstancedMesh(lugGeo, titaniumMat, lugCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      dummy.position.set(0, Math.cos(a) * (outerRadius - 0.026), Math.sin(a) * (outerRadius - 0.026));
      dummy.rotation.set(-a, 0, 0);
      dummy.updateMatrix();
      lugInst.setMatrixAt(i, dummy.matrix);
    }
    lugInst.instanceMatrix.needsUpdate = true;
    lugInst.computeBoundingSphere();
    group.add(lugInst);
  }

  // CNC brushed face disc
  if (faceMat) {
    const faceGeo = new THREE.RingGeometry(innerRadius + 0.115, rimInner + 0.01, 64);
    const facePos = new THREE.Mesh(faceGeo, faceMat);
    facePos.rotation.y = Math.PI / 2;
    facePos.position.x = halfT - recessDepth * 1.06;
    group.add(facePos);

    const faceNeg = new THREE.Mesh(faceGeo, faceMat);
    faceNeg.rotation.y = -Math.PI / 2;
    faceNeg.position.x = -(halfT - recessDepth * 1.06);
    group.add(faceNeg);
  }

  // Optical sapphire / glass transmission lens inlaid over the brushed face!
  if (includeGlassLens && glassMat) {
    const lensGeo = new THREE.CylinderGeometry(rimInner + 0.005, rimInner + 0.005, 0.018, 64);
    lensGeo.rotateZ(Math.PI / 2);
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(lensGeo, glassMat);
      lens.position.x = s * (halfT - recessDepth * 0.62);
      lens.renderOrder = 2;
      group.add(lens);
    }
  }

  // High-subdivision clearcoat electric-lime chamfer ring
  if (includeAccentRing) {
    const ringGeo = new THREE.TorusGeometry(outerRadius - b2 * 0.45, 0.02, 18, 84);
    ringGeo.rotateY(Math.PI / 2);
    group.add(new THREE.Mesh(ringGeo, limeMat));
  }

  // Precision stainless hex socket bolts
  if (boltCount > 0 && boltGeo) {
    const boltRadius = (innerRadius + rimInner) * 0.56;
    const inst = new THREE.InstancedMesh(boltGeo, chromeMat, boltCount * 2);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const s of [-1, 1]) {
      for (let i = 0; i < boltCount; i++) {
        const angle = (i / boltCount) * Math.PI * 2 + Math.PI / boltCount;
        dummy.position.set(
          s * (halfT - recessDepth * 0.88),
          Math.cos(angle) * boltRadius,
          Math.sin(angle) * boltRadius
        );
        dummy.rotation.set(0, 0, Math.PI / 2);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // Internal machined brass/titanium locating dowels (visible during exploded scroll!)
  if (dowelCount > 0 && dowelGeo) {
    const dowelR = innerRadius + 0.24;
    const dInst = new THREE.InstancedMesh(dowelGeo, brassMat, dowelCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < dowelCount; i++) {
      const a = (i / dowelCount) * Math.PI * 2;
      dummy.position.set(0, Math.cos(a) * dowelR, Math.sin(a) * dowelR);
      dummy.rotation.set(0, 0, Math.PI / 2);
      dummy.updateMatrix();
      dInst.setMatrixAt(i, dummy.matrix);
    }
    dInst.instanceMatrix.needsUpdate = true;
    dInst.computeBoundingSphere();
    group.add(dInst);
  }

  return group;
}

function createSpinLockCollar(chromeMat, titaniumMat, limeMat, lobeGeo, isSoftwareGl) {
  const collar = new THREE.Group();

  const pts = [
    new THREE.Vector2(0.142, -0.112),
    new THREE.Vector2(0.305, -0.112),
    new THREE.Vector2(0.365, -0.072),
    new THREE.Vector2(0.365, 0.058),
    new THREE.Vector2(0.295, 0.112),
    new THREE.Vector2(0.142, 0.112),
    new THREE.Vector2(0.142, -0.112),
  ];
  const bodyGeo = new THREE.LatheGeometry(pts, 48);
  bodyGeo.rotateZ(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, limeMat);
  body.castShadow = !isSoftwareGl;
  collar.add(body);

  // Anisotropic brushed thrust washer
  const washerGeo = new THREE.TorusGeometry(0.25, 0.022, 16, 48);
  washerGeo.rotateY(Math.PI / 2);
  const washer = new THREE.Mesh(washerGeo, chromeMat);
  washer.position.x = -0.102;
  collar.add(washer);

  // 6 beveled extruded titanium grip lobes
  const inst = new THREE.InstancedMesh(lobeGeo, titaniumMat, 6);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    dummy.position.set(-0.004, Math.cos(a) * 0.354, Math.sin(a) * 0.354);
    dummy.rotation.set(-a, 0, 0);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  collar.add(inst);

  return collar;
}

// ── Architectural Studio Stage: Beveled Plinth, Glass Fins & I-Beam Rack ──
function buildArchitecturalStage(scene, { basaltTex, shadowTex, glassMat, isSoftwareGl }) {
  const stageGroup = new THREE.Group();

  const plinthMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: basaltTex,
    roughness: 0.56,
    metalness: 0.14,
    clearcoat: 0.28,
    clearcoatRoughness: 0.38,
  });

  const trimSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0x454a43,
    roughness: 0.26,
    metalness: 0.9,
    anisotropy: 0.72,
    clearcoat: 0.2,
    clearcoatRoughness: 0.24,
  });

  const beamMat = new THREE.MeshPhysicalMaterial({
    color: 0x171a16,
    roughness: 0.46,
    metalness: 0.72,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
  });

  const limeDatumMat = new THREE.MeshBasicMaterial({
    color: 0xc6ff00,
    transparent: true,
    opacity: 0.42,
  });

  const deckY = -1.68;

  // Rounded-corner beveled basalt monolithic slab
  const plinthGeo = createBeveledPlinthGeometry(10.8, 5.4, 0.24);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.set(0, deckY - 0.155, -0.4);
  plinth.receiveShadow = !isSoftwareGl;
  stageGroup.add(plinth);

  // Optical glass inlay tray flush atop basalt plinth catching soft studio glare
  const inlayGeo = createBeveledPlinthGeometry(6.8, 2.35, 0.024);
  const inlay = new THREE.Mesh(inlayGeo, glassMat);
  inlay.position.set(0, deckY + 0.012, 0);
  inlay.renderOrder = 1;
  stageGroup.add(inlay);

  // Machined brushed steel perimeter curb rail
  const frontRail = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.042, 0.065), trimSteelMat);
  frontRail.position.set(0, deckY - 0.01, 2.32);
  stageGroup.add(frontRail);

  // Calibrated hairline lime datum strip embedded beneath the glass inlay
  const datumLine = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.022), limeDatumMat);
  datumLine.rotation.x = -Math.PI / 2;
  datumLine.position.set(0, deckY + 0.004, 0);
  stageGroup.add(datumLine);

  const tickGeo = new THREE.PlaneGeometry(0.02, 0.3);
  const tickInst = new THREE.InstancedMesh(tickGeo, limeDatumMat, 5);
  const dummy = new THREE.Object3D();
  [-2.8, -1.4, 0, 1.4, 2.8].forEach((x, idx) => {
    dummy.position.set(x, deckY + 0.005, 0);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    tickInst.setMatrixAt(idx, dummy.matrix);
  });
  tickInst.instanceMatrix.needsUpdate = true;
  tickInst.computeBoundingSphere();
  stageGroup.add(tickInst);

  // True beveled extruded structural steel I-beam uprights & top cross-beam
  const iColumnGeo = createBeveledIBeamGeometry(0.28, 0.24, 0.045, 0.055, 6.4);
  iColumnGeo.rotateX(Math.PI / 2);

  const iHeaderGeo = createBeveledIBeamGeometry(0.24, 0.2, 0.04, 0.05, 7.6);
  iHeaderGeo.rotateY(Math.PI / 2);

  const rackGroup = new THREE.Group();
  rackGroup.position.set(0, 1.5, -3.55);

  for (const x of [-3.65, 3.65]) {
    const col = new THREE.Mesh(iColumnGeo, beamMat);
    col.position.set(x, 0, 0);
    rackGroup.add(col);

    const foot = new THREE.Mesh(createBeveledPlinthGeometry(0.66, 0.66, 0.065), trimSteelMat);
    foot.position.set(x, -3.14, 0);
    rackGroup.add(foot);
  }

  const header = new THREE.Mesh(iHeaderGeo, beamMat);
  header.position.set(0, 2.85, 0);
  rackGroup.add(header);

  const midBar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 7.3, 24), trimSteelMat);
  midBar.rotation.z = Math.PI / 2;
  midBar.position.set(0, 1.95, 0.09);
  rackGroup.add(midBar);

  // Vertical architectural transmissive glass acoustic/studio fin panels (adds real refraction & bokeh)
  const finGeo = createBeveledPlinthGeometry(1.18, 0.055, 4.9);
  const finRailGeo = new THREE.BoxGeometry(1.24, 0.08, 0.12);
  for (const x of [-4.65, 4.65]) {
    const fin = new THREE.Mesh(finGeo, glassMat);
    fin.position.set(x, -0.7, -0.35);
    fin.renderOrder = 1;
    rackGroup.add(fin);

    const botRail = new THREE.Mesh(finRailGeo, trimSteelMat);
    botRail.position.set(x, -3.14, -0.35);
    rackGroup.add(botRail);

    const topRail = new THREE.Mesh(finRailGeo, trimSteelMat);
    topRail.position.set(x, 1.75, -0.35);
    rackGroup.add(topRail);
  }

  stageGroup.add(rackGroup);

  // Soft contact shadow disc grounded flush on basalt slab
  const shadowGeo = new THREE.PlaneGeometry(6.0, 2.5);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = deckY + 0.022;
  stageGroup.add(shadowPlane);

  scene.add(stageGroup);
  return { stageGroup, shadowPlane, shadowMat, datumLine, limeDatumMat };
}

export function initHeroScene(container, options = {}) {
  const { onFallback } = options;
  if (!container) return null;

  const { supported, isSoftwareGl } = detectSoftwareWebGL();
  if (!supported) {
    container.dataset.ready = 'fallback';
    if (typeof onFallback === 'function') onFallback();
    return null;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    container.dataset.ready = 'fallback';
    if (typeof onFallback === 'function') onFallback();
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);

  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);
  renderer.setSize(width, height, false);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x080908, 0.062);
  let bgGlowTex = null;
  if (!isSoftwareGl) {
    // Opaque obsidian background ensures EffectComposer + BokehPass matches the hero surface seamlessly on GPUs
    scene.background = new THREE.Color(0x080908);
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const gCtx = glowCanvas.getContext('2d');
    const grad = gCtx.createRadialGradient(128, 128, 10, 128, 128, 128);
    grad.addColorStop(0, 'rgba(198, 255, 0, 0.22)');
    grad.addColorStop(0.45, 'rgba(110, 148, 0, 0.07)');
    grad.addColorStop(1, 'rgba(8, 9, 8, 0)');
    gCtx.fillStyle = grad;
    gCtx.fillRect(0, 0, 256, 256);
    bgGlowTex = new THREE.CanvasTexture(glowCanvas);
    bgGlowTex.colorSpace = THREE.SRGBColorSpace;
    const bgGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 12),
      new THREE.MeshBasicMaterial({ map: bgGlowTex, transparent: true, depthWrite: false })
    );
    bgGlow.position.set(0.4, 0.8, -6.2);
    scene.add(bgGlow);
  }

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.032);
  scene.environment = envRT.texture;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 45);
  const baseCamPos = new THREE.Vector3();
  const baseLookAt = new THREE.Vector3();

  function updateCameraFraming(w, h) {
    const aspect = w / Math.max(h, 1);
    camera.aspect = aspect;
    if (aspect < 0.78) {
      camera.fov = 38;
      baseCamPos.set(0.45, 2.35, 17.6);
      baseLookAt.set(0, -1.95, 0);
    } else if (aspect < 1.15) {
      camera.fov = 36;
      baseCamPos.set(0.65, 1.55, 11.8);
      baseLookAt.set(0, -0.85, 0);
    } else {
      camera.fov = 32;
      baseCamPos.set(0.62, 1.48, 10.3);
      baseLookAt.set(-0.78, -0.62, 0);
    }
    camera.position.copy(baseCamPos);
    camera.lookAt(baseLookAt);
    camera.updateProjectionMatrix();
  }
  updateCameraFraming(width, height);

  // ── Studio Lighting: Warm Key + Cool Fill + Lime Rim + RectAreaLight Softboxes ──
  const hemiLight = new THREE.HemisphereLight(0xdce6f2, 0x161914, 0.96);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 3.0);
  keyLight.position.set(4.8, 7.6, 5.4);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.radius = 4;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    const d = 5.4;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.018;
  }
  scene.add(keyLight);

  const limeRim = new THREE.DirectionalLight(0xc6ff00, 1.95);
  limeRim.position.set(-5.2, 1.9, -4.6);
  scene.add(limeRim);

  const coolFill = new THREE.DirectionalLight(0xa2bad6, 0.86);
  coolFill.position.set(-3.4, 3.1, 4.4);
  scene.add(coolFill);

  const stripPoint = new THREE.PointLight(0xf6f8f2, 9.5, 12, 2);
  stripPoint.position.set(1.2, 2.4, 2.8);
  scene.add(stripPoint);

  // Studio softbox area lights for authentic broad specular strips on real GPUs
  let softboxMain = null;
  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    softboxMain = new THREE.RectAreaLight(0xfaf8f0, 4.2, 5.6, 1.2);
    softboxMain.position.set(0.8, 3.8, 3.6);
    softboxMain.lookAt(0, 0, 0);
    scene.add(softboxMain);

    const softboxRim = new THREE.RectAreaLight(0xc6ff00, 2.4, 4.2, 0.7);
    softboxRim.position.set(-4.2, 1.2, -3.0);
    softboxRim.lookAt(0, 0, 0);
    scene.add(softboxRim);
  }

  // ── Procedural PBR Physical Materials ────────────────────────
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const { bumpTex: knurlBump, roughTex: knurlRough } = createKnurlMaps(maxAniso);
  const threadBump = createThreadTexture(maxAniso);
  const { bumpTex: rubberGrain } = createRubberMaps(maxAniso);
  const plateFaceTex = createBrushedMetalFaceTexture(maxAniso, 'CF', 'PRITM NAGAR');
  const basaltTex = createBasaltFloorTexture(maxAniso);
  const shadowTex = createContactShadowTexture();
  const dustTex = createDustSpriteTexture();

  const knurledSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce0d8,
    metalness: 0.96,
    roughness: 0.34,
    bumpMap: knurlBump,
    bumpScale: 0.04,
    roughnessMap: knurlRough,
    anisotropy: 0.78,
    clearcoat: 0.25,
    clearcoatRoughness: 0.2,
  });

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef0ea,
    metalness: 0.98,
    roughness: 0.14,
    anisotropy: 0.85,
    anisotropyRotation: Math.PI / 4,
    clearcoat: 0.35,
    clearcoatRoughness: 0.12,
  });

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0x4c5149,
    metalness: 0.9,
    roughness: 0.28,
    anisotropy: 0.68,
    clearcoat: 0.3,
    clearcoatRoughness: 0.22,
  });

  const brassSpacerMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2ab74,
    metalness: 0.92,
    roughness: 0.26,
    clearcoat: 0.22,
    clearcoatRoughness: 0.22,
  });

  const threadedSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xb6bcb0,
    metalness: 0.94,
    roughness: 0.24,
    bumpMap: threadBump,
    bumpScale: 0.046,
    anisotropy: 0.65,
  });

  const rubberPlateMat = new THREE.MeshPhysicalMaterial({
    color: 0x20231e,
    metalness: 0.12,
    roughness: 0.68,
    bumpMap: rubberGrain,
    bumpScale: 0.02,
    sheen: 0.25,
    sheenColor: new THREE.Color(0x464d42),
    sheenRoughness: 0.62,
    clearcoat: 0.18,
    clearcoatRoughness: 0.48,
  });

  const castGunmetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x2e332c,
    metalness: 0.72,
    roughness: 0.34,
    bumpMap: rubberGrain,
    bumpScale: 0.008,
    anisotropy: 0.45,
    clearcoat: 0.24,
    clearcoatRoughness: 0.36,
  });

  const plateFaceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: plateFaceTex,
    metalness: 0.58,
    roughness: 0.34,
    anisotropy: 0.8,
  });

  const limeAnodizedMat = new THREE.MeshPhysicalMaterial({
    color: 0xc6ff00,
    emissive: 0x3b4d00,
    emissiveIntensity: 0.34,
    metalness: 0.38,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
  });

  // Real optical glass transmission material (gracefully drops multi-pass transmission on software WebGL)
  const opticalGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2dc,
    metalness: 0.0,
    roughness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.94,
    ior: 1.56,
    thickness: 0.32,
    attenuationColor: new THREE.Color(0xcff09e),
    attenuationDistance: 4.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: isSoftwareGl ? 0.16 : 1.0,
    depthWrite: !isSoftwareGl,
  });

  // ── Build Stage & Hero Dumbbell ──────────────────────────────
  const stage = buildArchitecturalStage(scene, {
    basaltTex,
    shadowTex,
    glassMat: opticalGlassMat,
    isSoftwareGl,
  });

  const rootPivot = new THREE.Group();
  rootPivot.rotation.set(0.14, -0.44, 0.14);
  scene.add(rootPivot);

  // High-subdivision contoured ergonomic steel handle (56 segments)
  const handlePts = [
    new THREE.Vector2(0.0, -0.94),
    new THREE.Vector2(0.132, -0.94),
    new THREE.Vector2(0.148, -0.82),
    new THREE.Vector2(0.155, -0.58),
    new THREE.Vector2(0.163, -0.28),
    new THREE.Vector2(0.168, 0.0),
    new THREE.Vector2(0.163, 0.28),
    new THREE.Vector2(0.155, 0.58),
    new THREE.Vector2(0.148, 0.82),
    new THREE.Vector2(0.132, 0.94),
    new THREE.Vector2(0.0, 0.94),
  ];
  const handleGeo = new THREE.LatheGeometry(handlePts, 56);
  handleGeo.rotateZ(Math.PI / 2);
  const handleMesh = new THREE.Mesh(handleGeo, knurledSteelMat);
  handleMesh.castShadow = !isSoftwareGl;
  rootPivot.add(handleMesh);

  const centerBandGeo = new THREE.CylinderGeometry(0.174, 0.174, 0.044, 48);
  centerBandGeo.rotateZ(Math.PI / 2);
  rootPivot.add(new THREE.Mesh(centerBandGeo, limeAnodizedMat));

  // Precision beveled flange shoulders + threaded sleeves + chamfered hex caps
  const flangePts = [
    new THREE.Vector2(0.132, 0),
    new THREE.Vector2(0.305, 0),
    new THREE.Vector2(0.365, 0.028),
    new THREE.Vector2(0.365, 0.106),
    new THREE.Vector2(0.312, 0.14),
    new THREE.Vector2(0.148, 0.14),
  ];
  const flangeGeo = new THREE.LatheGeometry(flangePts, 48);
  flangeGeo.rotateZ(-Math.PI / 2);

  const sleeveGeo = new THREE.CylinderGeometry(0.136, 0.136, 1.44, 40);
  sleeveGeo.rotateZ(Math.PI / 2);

  const endCapGeo = createBeveledLugGeometry(0.28, 0.28, 0.072);
  endCapGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const flange = new THREE.Mesh(flangeGeo, chromeMat);
    flange.position.x = side * 0.94;
    if (side === -1) flange.rotation.y = Math.PI;
    rootPivot.add(flange);

    const sleeve = new THREE.Mesh(sleeveGeo, threadedSteelMat);
    sleeve.position.x = side * 1.69;
    rootPivot.add(sleeve);

    const cap = new THREE.Mesh(endCapGeo, titaniumMat);
    cap.position.x = side * 2.43;
    rootPivot.add(cap);
  }

  const boltGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.026, 6);
  const dowelGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.21, 16);
  const lugGeo = createBeveledLugGeometry(0.21, 0.068, 0.052);
  const lobeGeo = createBeveledLugGeometry(0.145, 0.06, 0.068);
  const animatedParts = [];

  for (const side of [-1, 1]) {
    const pInner = createPlateGroup({
      outerRadius: 1.14,
      innerRadius: 0.142,
      thickness: 0.285,
      plateMat: rubberPlateMat,
      chromeMat,
      titaniumMat,
      brassMat: brassSpacerMat,
      limeMat: limeAnodizedMat,
      glassMat: null,
      faceMat: null,
      boltGeo,
      boltCount: 8,
      dowelGeo,
      dowelCount: 4,
      lugGeo,
      lugCount: 8,
      includeAccentRing: true,
      includeGlassLens: false,
      isSoftwareGl,
    });
    rootPivot.add(pInner);
    animatedParts.push({
      mesh: pInner,
      side,
      restX: side * 1.21,
      explodeOffset: 0.44,
      spawnOffset: 2.35,
      spinFactor: 0.35,
      tiltZ: 0.032,
      delay: 0.0,
    });

    const pMid = createPlateGroup({
      outerRadius: 0.92,
      innerRadius: 0.142,
      thickness: 0.24,
      plateMat: castGunmetalMat,
      chromeMat,
      titaniumMat,
      brassMat: brassSpacerMat,
      limeMat: limeAnodizedMat,
      glassMat: null,
      faceMat: null,
      boltGeo,
      boltCount: 6,
      dowelGeo,
      dowelCount: 3,
      lugGeo,
      lugCount: 6,
      includeAccentRing: false,
      includeGlassLens: false,
      isSoftwareGl,
    });
    rootPivot.add(pMid);
    animatedParts.push({
      mesh: pMid,
      side,
      restX: side * 1.5,
      explodeOffset: 1.04,
      spawnOffset: 3.15,
      spinFactor: -0.62,
      tiltZ: 0.052,
      delay: 0.11,
    });

    const pOuter = createPlateGroup({
      outerRadius: 0.71,
      innerRadius: 0.142,
      thickness: 0.205,
      plateMat: rubberPlateMat,
      chromeMat,
      titaniumMat,
      brassMat: brassSpacerMat,
      limeMat: limeAnodizedMat,
      glassMat: opticalGlassMat,
      faceMat: plateFaceMat,
      boltGeo,
      boltCount: 0,
      dowelGeo: null,
      dowelCount: 0,
      lugGeo: null,
      lugCount: 0,
      includeAccentRing: true,
      includeGlassLens: true,
      isSoftwareGl,
    });
    rootPivot.add(pOuter);
    animatedParts.push({
      mesh: pOuter,
      side,
      restX: side * 1.75,
      explodeOffset: 1.66,
      spawnOffset: 3.9,
      spinFactor: 0.98,
      tiltZ: 0.07,
      delay: 0.22,
    });

    const collar = createSpinLockCollar(chromeMat, titaniumMat, limeAnodizedMat, lobeGeo, isSoftwareGl);
    rootPivot.add(collar);
    animatedParts.push({
      mesh: collar,
      side,
      restX: side * 1.99,
      explodeOffset: 2.34,
      spawnOffset: 4.75,
      spinFactor: 4.6,
      tiltZ: 0.0,
      delay: 0.34,
    });
  }

  // Subtle floating dust motes catching light
  const moteCount = 48;
  const motePositions = new Float32Array(moteCount * 3);
  const moteRng = seededRand(2026);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (moteRng() - 0.5) * 10.2;
    motePositions[i * 3 + 1] = (moteRng() - 0.42) * 4.8;
    motePositions[i * 3 + 2] = (moteRng() - 0.5) * 4.6 - 0.6;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: dustTex,
    size: 0.085,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // ── Depth of Field Post-Processing (GPU path via EffectComposer + BokehPass) ──
  let composer = null;
  let bokehPass = null;
  if (!isSoftwareGl) {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    bokehPass = new BokehPass(scene, camera, {
      focus: camera.position.distanceTo(rootPivot.position),
      aperture: 0.00055,
      maxblur: 0.0052,
    });
    composer.addPass(bokehPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);
  }

  // ── Animation, Controls & Paced Loop ───────────────────────
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;

  let disposed = false;
  let inViewport = true;
  let tabVisible = !document.hidden;
  let frameId = 0;
  let elapsed = 0;
  let lastTime = performance.now();
  const startWallTime = performance.now();

  let assemblyTime = reducedMotion ? 2.5 : 0;
  const assemblyDuration = 1.4;

  let targetExplode = 0;
  let currentExplode = 0;

  let isDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let dragRotY = 0;
  let dragRotX = 0;
  let velRotY = 0;
  let velRotX = 0;
  let parallaxX = 0;
  let parallaxY = 0;
  let curParallaxX = 0;
  let curParallaxY = 0;

  const baseRotX = 0.14;
  const baseRotY = -0.44;
  const baseRotZ = 0.14;

  function applyPartTransforms() {
    for (let i = 0; i < animatedParts.length; i++) {
      const part = animatedParts[i];
      const localT = reducedMotion
        ? 1
        : Math.max(0, Math.min(1, (assemblyTime - part.delay) / (assemblyDuration - 0.34)));
      const assembledFrac = easeOutCubic(localT);
      const spawnOffset = (1 - assembledFrac) * part.spawnOffset;
      const explodeOffset = currentExplode * part.explodeOffset;

      part.mesh.position.x = part.restX + part.side * (spawnOffset + explodeOffset);
      part.mesh.rotation.x = part.side * ((1 - assembledFrac) * part.spinFactor * 0.7 + currentExplode * part.spinFactor);
      part.mesh.rotation.z = part.side * (currentExplode * part.tiltZ);
    }

    const avgAssembly = reducedMotion ? 1 : Math.min(1, assemblyTime / assemblyDuration);
    container.dataset.assembly = avgAssembly.toFixed(2);
    container.dataset.explode = currentExplode.toFixed(2);
    container.dataset.paused = String(!shouldAnimate());
    container.dataset.dof = bokehPass ? 'active' : 'direct';
  }

  function updatePose(dt) {
    if (!reducedMotion) {
      assemblyTime = Math.min(assemblyDuration + 0.5, (performance.now() - startWallTime) / 1000);
      elapsed += dt;
    }

    const dampLambda = reducedMotion ? 24 : 7.0;
    currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, dampLambda, dt);
    curParallaxX = THREE.MathUtils.damp(curParallaxX, parallaxX, 4.5, dt);
    curParallaxY = THREE.MathUtils.damp(curParallaxY, parallaxY, 4.5, dt);

    if (!isDragging) {
      dragRotY += velRotY * dt;
      dragRotX += velRotX * dt;
      const friction = Math.exp(-5.0 * dt);
      velRotY *= friction;
      velRotX *= friction;
      dragRotX = THREE.MathUtils.damp(dragRotX, 0, 2.1, dt);
    }

    const clampedPitch = THREE.MathUtils.clamp(baseRotX + dragRotX, -0.55, 0.68);
    const idleYaw = reducedMotion ? 0 : Math.sin(elapsed * 0.36) * 0.24 + elapsed * 0.1;
    const scrollYaw = currentExplode * 0.44;
    const floatY = reducedMotion ? 0 : Math.sin(elapsed * 0.95) * 0.065;

    rootPivot.rotation.set(
      clampedPitch + currentExplode * 0.1,
      baseRotY + dragRotY + idleYaw + scrollYaw,
      baseRotZ - currentExplode * 0.07
    );
    rootPivot.position.y = floatY + currentExplode * 0.28;

    const explodeScale = 1 - currentExplode * 0.15;
    rootPivot.scale.setScalar(explodeScale);

    camera.position.set(
      baseCamPos.x + curParallaxX * 0.42 - currentExplode * 0.68,
      baseCamPos.y + curParallaxY * 0.26 + currentExplode * 0.16,
      baseCamPos.z - currentExplode * 0.55
    );
    camera.lookAt(baseLookAt.x, baseLookAt.y + currentExplode * 0.14, baseLookAt.z);

    if (bokehPass) {
      bokehPass.uniforms.focus.value = camera.position.distanceTo(rootPivot.position);
    }

    stripPoint.position.set(1.2 + curParallaxX * 2.2, 2.4 + curParallaxY * 0.9, 2.8);
    if (softboxMain) {
      softboxMain.position.set(0.8 + curParallaxX * 1.6, 3.8, 3.6);
      softboxMain.lookAt(0, rootPivot.position.y, 0);
    }

    stage.datumLine.scale.x = 0.72 + currentExplode * 0.68;
    stage.limeDatumMat.opacity = 0.22 + currentExplode * 0.58;
    stage.shadowPlane.scale.set(1 + currentExplode * 0.55, 1, 1);
    stage.shadowMat.opacity = Math.max(0.2, 0.78 - floatY * 0.6 - currentExplode * 0.28);

    motes.rotation.y = reducedMotion ? 0 : elapsed * 0.024;
    _tmpVec.set(0, reducedMotion ? 0 : Math.sin(elapsed * 0.3) * 0.1, 0);
    motes.position.copy(_tmpVec);

    applyPartTransforms();
  }

  function renderOnce() {
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  function shouldAnimate() {
    if (disposed || !inViewport || !tabVisible) return false;
    if (reducedMotion) {
      return (
        Math.abs(currentExplode - targetExplode) > 0.002 ||
        isDragging ||
        Math.abs(velRotY) > 0.005 ||
        Math.abs(velRotX) > 0.005
      );
    }
    return true;
  }

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 90);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 85);
      }
    };
    frameId = window.setTimeout(poll, 6);
  }

  let loopRunning = false;
  function renderFrame() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.06, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    updatePose(dt);
    renderOnce();

    if (shouldAnimate()) {
      if (isSoftwareGl) afterDraw(renderFrame);
      else frameId = window.requestAnimationFrame(renderFrame);
    } else {
      loopRunning = false;
      container.dataset.paused = 'true';
    }
  }

  function ensureRunning() {
    if (disposed || loopRunning || !inViewport || !tabVisible) return;
    loopRunning = true;
    lastTime = performance.now();
    container.dataset.paused = 'false';
    frameId = window.requestAnimationFrame(renderFrame);
  }

  function requestSingleRender() {
    if (disposed) return;
    if (shouldAnimate()) ensureRunning();
    else {
      updatePose(0.016);
      renderOnce();
    }
  }

  updatePose(reducedMotion ? 0.016 : 0.001);
  if (!isSoftwareGl) renderer.compile(scene, camera);
  renderOnce();
  container.dataset.ready = 'true';

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    isDragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    velRotY = 0;
    velRotX = 0;
    ensureRunning();
  }

  function onPointerMove(e) {
    const vw = Math.max(window.innerWidth, 1);
    const vh = Math.max(window.innerHeight, 1);
    parallaxX = (e.clientX / vw - 0.5) * 2;
    parallaxY = -(e.clientY / vh - 0.5) * 2;

    if (!isDragging) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    dragRotY += dx * 0.0085;
    dragRotX += dy * 0.006;
    velRotY = dx * 0.14;
    velRotX = dy * 0.08;
    if (reducedMotion) requestSingleRender();
  }

  function onPointerUp() {
    isDragging = false;
  }

  container.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });

  const resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry || disposed) return;
    const w = Math.max(Math.round(entry.contentRect.width), 1);
    const h = Math.max(Math.round(entry.contentRect.height), 1);
    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
    }
    updateCameraFraming(w, h);
    requestSingleRender();
  });
  resizeObserver.observe(container);

  const heroSection = container.closest('.hero') || container;
  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      inViewport = Boolean(entries[0]?.isIntersecting);
      container.dataset.paused = String(!inViewport || !tabVisible);
      if (inViewport && tabVisible) ensureRunning();
    },
    { threshold: 0.02 }
  );
  intersectionObserver.observe(heroSection);

  function onVisibilityChange() {
    tabVisible = !document.hidden;
    if (tabVisible && inViewport) ensureRunning();
    else container.dataset.paused = 'true';
  }
  document.addEventListener('visibilitychange', onVisibilityChange);

  function onReducedMotionChange(e) {
    reducedMotion = e.matches;
    if (reducedMotion) {
      assemblyTime = assemblyDuration + 0.5;
      requestSingleRender();
    } else {
      ensureRunning();
    }
  }
  reducedMotionQuery.addEventListener('change', onReducedMotionChange);

  function onContextLost(e) {
    e.preventDefault();
    disposed = true;
    window.cancelAnimationFrame(frameId);
    window.clearTimeout(frameId);
    container.dataset.ready = 'fallback';
    if (typeof onFallback === 'function') onFallback();
  }
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

  if (!reducedMotion) ensureRunning();

  return {
    setScrollProgress(progress) {
      const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
      targetExplode = easeInOutCubic(clamped);
      if (reducedMotion) {
        currentExplode = targetExplode;
        requestSingleRender();
      } else {
        ensureRunning();
      }
    },
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      envRT.dispose();
      knurlBump.dispose();
      knurlRough.dispose();
      threadBump.dispose();
      rubberGrain.dispose();
      plateFaceTex.dispose();
      basaltTex.dispose();
      shadowTex.dispose();
      dustTex.dispose();
      if (bgGlowTex) bgGlowTex.dispose();
      if (composer) composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
