import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Camera, Layers, Lock, LockOpen, RotateCcw } from 'lucide-react';

export type WaterMode = 'ice' | 'cold' | 'purified';
export type ActorAnimation = 'none' | 'cat-blocked' | 'cat-spill' | 'human-dispense';

// Module-scope reusable math objects (Zero-GC in render loop)
const _targetCamPos = new THREE.Vector3();
const _targetCtrl = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRendererWithStudio(
  container: HTMLElement,
  isSoftwareGl: boolean,
  bgColor: number
) {
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(container.clientWidth || 600, container.clientHeight || 420);
  renderer.setClearColor(bgColor, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bgColor);
  scene.fog = new THREE.Fog(bgColor, 8, 20);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  pmremGenerator.dispose();

  // 3-Point Studio Lighting + Warm/Cool Contrast
  const hemi = new THREE.HemisphereLight(0xeef4ff, 0xd8dee9, 0.75);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff5ea, 1.85);
  keyLight.position.set(3.5, 5.2, 4.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 16;
  const d = 3.2;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.75);
  fillLight.position.set(-4.0, 2.5, 2.5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, 0.9);
  rimLight.position.set(0.5, 4.0, -4.5);
  scene.add(rimLight);

  return { renderer, scene };
}

function scheduleAfterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  setTimerId: (id: number) => void
) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (gl && typeof gl.fenceSync === 'function') {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        setTimerId(window.setTimeout(poll, 5));
      } else {
        if (sync) gl.deleteSync(sync);
        setTimerId(window.setTimeout(cb, 80));
      }
    };
    setTimerId(window.setTimeout(poll, 5));
  } else {
    setTimerId(window.setTimeout(cb, 80));
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.12)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTouchPanelTexture(
  activeMode: WaterMode,
  isDanger: boolean,
  isDispensing: boolean,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 280;
  const ctx = canvas.getContext('2d')!;
  drawTouchPanel(ctx, activeMode, isDanger, isDispensing);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function drawTouchPanel(
  ctx: CanvasRenderingContext2D,
  activeMode: WaterMode,
  isDanger: boolean,
  isDispensing: boolean
) {
  ctx.fillStyle = '#141418';
  ctx.fillRect(0, 0, 1024, 280);

  // Subtle top highlight line
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(16, 12, 992, 2);

  const buttons: { key: WaterMode | 'dispense'; label: string; x: number }[] = [
    { key: 'ice', label: '얼음', x: 32 },
    { key: 'cold', label: '냉수', x: 274 },
    { key: 'purified', label: '정수', x: 516 },
    { key: 'dispense', label: '출수', x: 758 },
  ];

  buttons.forEach((btn) => {
    const isActive = btn.key === activeMode;
    const isDisp = btn.key === 'dispense';
    let bg = 'rgba(255,255,255,0.07)';
    let stroke = 'rgba(255,255,255,0.12)';
    let fg = '#CBD5E1';

    if (isDisp) {
      if (isDanger) {
        bg = '#EF4444';
        stroke = '#FCA5A5';
        fg = '#FFFFFF';
      } else {
        bg = isDispensing ? '#1D4ED8' : '#2563EB';
        stroke = isDispensing ? '#93C5FD' : '#3B82F6';
        fg = '#FFFFFF';
      }
    } else if (isActive) {
      bg = 'rgba(56, 189, 248, 0.22)';
      stroke = 'rgba(125, 211, 252, 0.8)';
      fg = '#E0F2FE';
    }

    ctx.fillStyle = bg;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(btn.x, 34, 234, 212, 28);
    ctx.fill();
    ctx.stroke();

    const cx = btn.x + 117;
    const cy = 104;

    ctx.strokeStyle = fg;
    ctx.fillStyle = fg;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';

    if (btn.key === 'ice') {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 28);
      ctx.lineTo(cx, cy + 28);
      ctx.moveTo(cx - 24, cy - 14);
      ctx.lineTo(cx + 24, cy + 14);
      ctx.moveTo(cx + 24, cy - 14);
      ctx.lineTo(cx - 24, cy + 14);
      ctx.stroke();
    } else if (btn.key === 'cold') {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 28);
      ctx.bezierCurveTo(cx + 24, cy + 4, cx + 22, cy + 28, cx, cy + 28);
      ctx.bezierCurveTo(cx - 22, cy + 28, cx - 24, cy + 4, cx, cy - 28);
      ctx.fill();
    } else if (btn.key === 'purified') {
      ctx.beginPath();
      ctx.moveTo(cx - 28, cy - 8);
      ctx.quadraticCurveTo(cx - 14, cy - 22, cx, cy - 8);
      ctx.quadraticCurveTo(cx + 14, cy + 6, cx + 28, cy - 8);
      ctx.moveTo(cx - 28, cy + 14);
      ctx.quadraticCurveTo(cx - 14, cy, cx, cy + 14);
      ctx.quadraticCurveTo(cx + 14, cy + 28, cx + 28, cy + 14);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = fg;
    ctx.font = '700 40px "Pretendard", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(btn.label, cx, 206);
  });
}

function createShieldLabelTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2563EB';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 48px "Pretendard", "Noto Sans KR", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SAFE LOCK 0 · 0.8mm', 44, 80);
  ctx.fillStyle = '#DBEAFE';
  ctx.font = '600 38px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('MAGNETIC LOCK', 980, 78);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCalicoTextures(maxAniso: number) {
  // Torso calico texture
  const bodyCanvas = document.createElement('canvas');
  bodyCanvas.width = 512;
  bodyCanvas.height = 512;
  const bctx = bodyCanvas.getContext('2d')!;
  bctx.fillStyle = '#FAF9F6';
  bctx.fillRect(0, 0, 512, 512);

  // Ginger/Orange patches
  bctx.fillStyle = '#F97316';
  bctx.beginPath();
  bctx.ellipse(150, 180, 95, 78, 0.3, 0, Math.PI * 2);
  bctx.fill();
  bctx.beginPath();
  bctx.ellipse(390, 310, 90, 82, -0.4, 0, Math.PI * 2);
  bctx.fill();

  // Dark charcoal patches
  bctx.fillStyle = '#27272A';
  bctx.beginPath();
  bctx.ellipse(310, 145, 86, 74, -0.25, 0, Math.PI * 2);
  bctx.fill();
  bctx.beginPath();
  bctx.ellipse(120, 355, 84, 70, 0.2, 0, Math.PI * 2);
  bctx.fill();

  const bodyTex = new THREE.CanvasTexture(bodyCanvas);
  bodyTex.colorSpace = THREE.SRGBColorSpace;
  bodyTex.anisotropy = maxAniso;

  // Head calico texture (front face stays crisp white around muzzle, ears/crown have orange & black patches)
  const headCanvas = document.createElement('canvas');
  headCanvas.width = 512;
  headCanvas.height = 512;
  const hctx = headCanvas.getContext('2d')!;
  hctx.fillStyle = '#FAF9F6';
  hctx.fillRect(0, 0, 512, 512);
  // Left/top crown orange patch (away from front center u=0.25/0.75 depending on sphere wrap; keep patches nicely placed)
  hctx.fillStyle = '#F97316';
  hctx.beginPath();
  hctx.ellipse(90, 140, 90, 88, 0.2, 0, Math.PI * 2);
  hctx.fill();
  hctx.fillStyle = '#27272A';
  hctx.beginPath();
  hctx.ellipse(420, 145, 92, 92, -0.2, 0, Math.PI * 2);
  hctx.fill();

  const headTex = new THREE.CanvasTexture(headCanvas);
  headTex.colorSpace = THREE.SRGBColorSpace;
  headTex.anisotropy = maxAniso;

  return { bodyTex, headTex };
}

function createRoundedBoxShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

interface PurifierRig {
  root: THREE.Group;
  hingePivot: THREE.Group;
  shieldGroup: THREE.Group;
  shieldMat: THREE.MeshPhysicalMaterial;
  panelMat: THREE.MeshStandardMaterial;
  panelMesh: THREE.Mesh;
  panelCanvasTex: THREE.CanvasTexture;
  panelCtx: CanvasRenderingContext2D;
  cupWaterMesh: THREE.Mesh;
  hitButtons: THREE.Mesh[];
}

function build3DPurifier(
  isSoftwareGl: boolean,
  maxAniso: number
): PurifierRig {
  const root = new THREE.Group();

  const whiteBodyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.04,
  });
  const silverTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.22,
    metalness: 0.85,
  });
  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.48,
    metalness: 0.12,
  });

  // 1. Main Purifier Housing (Extruded Rounded Body)
  const bodyShape = createRoundedBoxShape(1.5, 1.38, 0.16);
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 2.25,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 4,
  });
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, whiteBodyMat);
  bodyMesh.position.set(0, 2.32, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // 2. Top Brushed Aluminum Trim Plate
  const capShape = createRoundedBoxShape(1.52, 1.4, 0.16);
  const capGeo = new THREE.ExtrudeGeometry(capShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  capGeo.rotateX(Math.PI / 2);
  const capMesh = new THREE.Mesh(capGeo, silverTrimMat);
  capMesh.position.set(0, 2.42, 0);
  capMesh.castShadow = true;
  root.add(capMesh);

  // 3. Dispenser Alcove Back & Base
  const alcoveBack = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.92, 0.34),
    darkRecessMat
  );
  alcoveBack.position.set(0, 0.72, 0.62);
  alcoveBack.receiveShadow = true;
  root.add(alcoveBack);

  // Stainless Drip Tray
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.08, 0.54),
    silverTrimMat
  );
  tray.position.set(0, 0.14, 0.78);
  tray.castShadow = true;
  tray.receiveShadow = true;
  root.add(tray);

  // Spout Nozzle
  const spout = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.085, 0.22, 24),
    silverTrimMat
  );
  spout.position.set(0, 1.18, 0.84);
  spout.castShadow = true;
  root.add(spout);

  // 4. Glass Tumbler + Water Inside
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.0,
    transmission: isSoftwareGl ? 0 : 0.85,
    transparent: true,
    opacity: isSoftwareGl ? 0.35 : 1,
    ior: 1.5,
    thickness: 0.15,
    depthWrite: false,
  });
  const glassMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.15, 0.46, 28, 1, true),
    glassMat
  );
  glassMesh.position.set(0, 0.41, 0.84);
  glassMesh.renderOrder = 3;
  root.add(glassMesh);

  const cupBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.04, 24),
    glassMat
  );
  cupBase.position.set(0, 0.2, 0.84);
  root.add(cupBase);

  const cupWaterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.15,
    metalness: 0.05,
    transparent: true,
    opacity: 0.75,
  });
  const cupWaterMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.145, 0.36, 24),
    cupWaterMat
  );
  cupWaterMesh.position.set(0, 0.39, 0.84);
  cupWaterMesh.scale.y = 0.45;
  root.add(cupWaterMesh);

  // 5. Angled Front Touch Panel Housing
  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 0.46, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.4 })
  );
  bezel.position.set(0, 1.92, 0.71);
  bezel.rotation.x = -0.22;
  bezel.castShadow = true;
  root.add(bezel);

  const panelCanvas = document.createElement('canvas');
  panelCanvas.width = 1024;
  panelCanvas.height = 280;
  const panelCtx = panelCanvas.getContext('2d')!;
  drawTouchPanel(panelCtx, 'ice', false, false);
  const panelCanvasTex = new THREE.CanvasTexture(panelCanvas);
  panelCanvasTex.colorSpace = THREE.SRGBColorSpace;
  panelCanvasTex.anisotropy = maxAniso;

  const panelMat = new THREE.MeshStandardMaterial({
    map: panelCanvasTex,
    emissiveMap: panelCanvasTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.48,
    roughness: 0.18,
    metalness: 0.1,
  });
  const panelMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.38), panelMat);
  panelMesh.position.set(0, 1.925, 0.775);
  panelMesh.rotation.x = -0.22;
  root.add(panelMesh);

  // Raycast invisible button hit zones over the 4 panel buttons
  const hitButtons: THREE.Mesh[] = [];
  const btnActions: (WaterMode | 'dispense')[] = ['ice', 'cold', 'purified', 'dispense'];
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  btnActions.forEach((act, idx) => {
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.08), hitMat);
    const localX = -0.47 + idx * 0.312;
    hit.position.set(localX, 1.925, 0.79);
    hit.rotation.x = -0.22;
    hit.userData.action = act;
    hit.layers.set(1);
    root.add(hit);
    hitButtons.push(hit);
  });

  // 6. SAFE LOCK 0 Hinged Cover Assembly
  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(0, 1.925, 0.785);
  shieldGroup.rotation.x = -0.22;

  // Pivot at top edge of the panel (+0.21 local Y)
  const hingePivot = new THREE.Group();
  hingePivot.position.set(0, 0.21, 0);
  shieldGroup.add(hingePivot);

  // Hinge Cylinder Spine
  const hingeBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 1.26, 20),
    silverTrimMat
  );
  hingeBar.rotation.z = Math.PI / 2;
  hingePivot.add(hingeBar);

  // Damper Knuckles
  [-0.38, 0.38].forEach((kx) => {
    const knuckle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.16, 18),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.7 })
    );
    knuckle.rotation.z = Math.PI / 2;
    knuckle.position.set(kx, 0, 0);
    hingePivot.add(knuckle);
  });

  // 0.8mm Crystal-Clear Polycarbonate Shield Plate
  const shieldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.86,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 1,
    ior: 1.52,
    thickness: 0.08,
    depthWrite: false,
  });

  const shieldShape = createRoundedBoxShape(1.4, 0.44, 0.05);
  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  const shieldPlate = new THREE.Mesh(shieldGeo, shieldMat);
  shieldPlate.position.set(0, -0.22, 0.032);
  shieldPlate.renderOrder = 5;
  hingePivot.add(shieldPlate);

  // Cobalt Blue Magnetic Lock Lip Bar at Bottom of Shield
  const labelTex = createShieldLabelTexture(maxAniso);
  const lockBarMat = new THREE.MeshStandardMaterial({
    map: labelTex,
    roughness: 0.25,
    metalness: 0.15,
  });
  const lockBar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.075, 0.035), lockBarMat);
  lockBar.position.set(0, -0.42, 0.048);
  hingePivot.add(lockBar);

  root.add(shieldGroup);

  return {
    root,
    hingePivot,
    shieldGroup,
    shieldMat,
    panelMat,
    panelMesh,
    panelCanvasTex,
    panelCtx,
    cupWaterMesh,
    hitButtons,
  };
}

interface CalicoCatRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
}

function build3DCalicoCat(maxAniso: number): CalicoCatRig {
  const root = new THREE.Group();
  const { bodyTex, headTex } = createCalicoTextures(maxAniso);

  const bodyMat = new THREE.MeshStandardMaterial({
    map: bodyTex,
    roughness: 0.78,
    metalness: 0.0,
  });
  const headMat = new THREE.MeshStandardMaterial({
    map: headTex,
    roughness: 0.75,
    metalness: 0.0,
  });
  const whiteFurMat = new THREE.MeshStandardMaterial({
    color: 0xfaf9f6,
    roughness: 0.78,
    metalness: 0.0,
  });
  const gingerMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.78,
    metalness: 0.0,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.8,
    metalness: 0.0,
  });
  const pinkMat = new THREE.MeshStandardMaterial({
    color: 0xfda4af,
    roughness: 0.5,
  });

  // 1. Seated Torso (Primary silhouette)
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.24, 0.34, 10, 20),
    bodyMat
  );
  torso.position.set(0, 0.39, 0);
  torso.rotation.x = -0.18;
  torso.castShadow = true;
  torso.receiveShadow = true;
  root.add(torso);

  // 2. Haunches
  [-0.17, 0.17].forEach((hx, i) => {
    const haunch = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 14),
      i === 0 ? gingerMat : charcoalMat
    );
    haunch.scale.set(0.85, 1.1, 1.15);
    haunch.position.set(hx, 0.18, -0.04);
    haunch.castShadow = true;
    root.add(haunch);
  });

  // 3. Front Legs & White Paws
  [-0.11, 0.11].forEach((px) => {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.048, 0.34, 14),
      whiteFurMat
    );
    leg.position.set(px, 0.2, 0.16);
    leg.castShadow = true;
    root.add(leg);

    const paw = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 14, 12),
      whiteFurMat
    );
    paw.scale.set(1, 0.65, 1.25);
    paw.position.set(px, 0.04, 0.21);
    paw.castShadow = true;
    root.add(paw);
  });

  // 4. Head Group (looks curiously up toward purifier)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0.11);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 22, 18), headMat);
  head.scale.set(1.06, 0.96, 1.0);
  head.castShadow = true;
  headGroup.add(head);

  // Cheek Muzzle
  const muzzle = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 14, 12),
    whiteFurMat
  );
  muzzle.scale.set(1.2, 0.78, 0.85);
  muzzle.position.set(0, -0.05, 0.16);
  headGroup.add(muzzle);

  // Ears (Left Ginger, Right Charcoal)
  const earGeo = new THREE.ConeGeometry(0.075, 0.17, 14);
  const earL = new THREE.Mesh(earGeo, gingerMat);
  earL.position.set(-0.13, 0.21, 0.01);
  earL.rotation.z = 0.28;
  earL.castShadow = true;
  headGroup.add(earL);

  const earR = new THREE.Mesh(earGeo, charcoalMat);
  earR.position.set(0.13, 0.21, 0.01);
  earR.rotation.z = -0.28;
  earR.castShadow = true;
  headGroup.add(earR);

  // Inner Pink Ears
  const innerEarGeo = new THREE.ConeGeometry(0.042, 0.11, 10);
  [-0.13, 0.13].forEach((ex, i) => {
    const inner = new THREE.Mesh(innerEarGeo, pinkMat);
    inner.position.set(ex, 0.195, 0.04);
    inner.rotation.z = i === 0 ? 0.28 : -0.28;
    headGroup.add(inner);
  });

  // Amber Eyes + Pupils
  const eyeAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.15,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.1,
  });
  [-0.078, 0.078].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), eyeAmberMat);
    eye.position.set(ex, 0.02, 0.182);
    headGroup.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), pupilMat);
    pupil.position.set(ex, 0.022, 0.204);
    headGroup.add(pupil);
  });

  // Pink Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), pinkMat);
  nose.scale.set(1.2, 0.85, 0.9);
  nose.position.set(0, -0.025, 0.232);
  headGroup.add(nose);

  root.add(headGroup);

  // 5. Curved Calico Tail
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0.08, 0.12, -0.2);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.22, 0.05, -0.1),
    new THREE.Vector3(0.36, 0.24, -0.04),
    new THREE.Vector3(0.32, 0.44, 0.06),
  ]);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 20, 0.044, 12, false);
  const tailMesh = new THREE.Mesh(tailGeo, charcoalMat);
  tailMesh.castShadow = true;
  tailGroup.add(tailMesh);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), gingerMat);
  tailTip.position.set(0.32, 0.44, 0.06);
  tailGroup.add(tailTip);

  root.add(tailGroup);

  return { root, headGroup, tailGroup };
}

function build3DCatPaw(maxAniso: number): THREE.Group {
  const pawGroup = new THREE.Group();
  const { bodyTex } = createCalicoTextures(maxAniso);
  const armMat = new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.78 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfaf9f6, roughness: 0.76 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.45 });

  // Forearm
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.72, 16), armMat);
  arm.position.set(0, 0.36, 0);
  arm.castShadow = true;
  pawGroup.add(arm);

  // Paw Palm
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 14), whiteMat);
  palm.scale.set(1.1, 0.72, 1.15);
  palm.position.set(0, 0.04, 0.04);
  palm.castShadow = true;
  pawGroup.add(palm);

  // Pink Jelly Pad (bottom)
  const mainPad = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), pinkMat);
  mainPad.scale.set(1.1, 0.45, 1.0);
  mainPad.position.set(0, -0.025, 0.05);
  pawGroup.add(mainPad);

  // 4 Toe Beans
  [-0.08, -0.028, 0.028, 0.08].forEach((tx, idx) => {
    const tz = idx === 0 || idx === 3 ? 0.12 : 0.15;
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), whiteMat);
    toe.position.set(tx, 0.02, tz);
    pawGroup.add(toe);

    const bean = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), pinkMat);
    bean.scale.set(1, 0.55, 1.1);
    bean.position.set(tx, -0.01, tz + 0.01);
    pawGroup.add(bean);
  });

  return pawGroup;
}

function build3DFinger(): THREE.Group {
  const fingerGroup = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c7aa, roughness: 0.55 });
  const nailMat = new THREE.MeshStandardMaterial({ color: 0xfce7dc, roughness: 0.25 });

  const shaft = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.52, 10, 16), skinMat);
  shaft.position.set(0, 0.3, 0);
  shaft.castShadow = true;
  fingerGroup.add(shaft);

  const nail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.02), nailMat);
  nail.position.set(0, 0.08, 0.06);
  fingerGroup.add(nail);

  return fingerGroup;
}

/* ============================================================================
 * 1. HERO 3D INTERACTIVE SHOWCASE
 * ============================================================================ */
export function Hero3DShowcase() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [coverOpen, setCoverOpen] = useState(false);
  const [camPreset, setCamPreset] = useState<'default' | 'front' | 'cat'>('default');
  const [webglError, setWebglError] = useState(false);

  const coverOpenRef = useRef(false);
  const camPresetRef = useRef<'default' | 'front' | 'cat'>('default');
  const presetDirtyRef = useRef(false);

  useEffect(() => {
    coverOpenRef.current = coverOpen;
  }, [coverOpen]);

  const selectPreset = (preset: 'default' | 'front' | 'cat') => {
    setCamPreset(preset);
    camPresetRef.current = preset;
    presetDirtyRef.current = true;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    let scene: THREE.Scene;

    try {
      const created = createRendererWithStudio(container, isSoftwareGl, 0xf3f5f8);
      renderer = created.renderer;
      scene = created.scene;
    } catch {
      setWebglError(true);
      return;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 600) / (container.clientHeight || 400),
      0.1,
      40
    );
    camera.position.set(2.45, 2.35, 3.85);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.32, 1.25, 0.15);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.4;
    controls.maxDistance = 7.2;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minPolarAngle = 0.25;
    controls.enablePan = false;
    controls.addEventListener('start', () => {
      presetDirtyRef.current = false;
    });

    // Studio Countertop Floor
    const counterMat = new THREE.MeshStandardMaterial({
      color: 0xe8ecf1,
      roughness: 0.72,
      metalness: 0.02,
    });
    const counter = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.16, 48), counterMat);
    counter.position.set(0.3, -0.08, 0.1);
    counter.receiveShadow = true;
    scene.add(counter);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Purifier + SAFE LOCK 0 Cover
    const purifier = build3DPurifier(isSoftwareGl, maxAniso);
    purifier.root.position.set(-0.45, 0, 0);
    scene.add(purifier.root);

    // Calico Cat Sitting Beside Purifier
    const calico = build3DCalicoCat(maxAniso);
    calico.root.position.set(1.02, 0, 0.48);
    calico.root.rotation.y = -0.78;
    scene.add(calico.root);

    // Ground Contact Shadows
    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const purShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.8), shadowMat);
    purShadow.rotation.x = -Math.PI / 2;
    purShadow.position.set(-0.45, 0.004, 0.15);
    scene.add(purShadow);

    const catShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), shadowMat);
    catShadow.rotation.x = -Math.PI / 2;
    catShadow.position.set(1.02, 0.004, 0.48);
    scene.add(catShadow);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    let frameId = 0;
    let timerId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      if (isVisible) {
        // Smoothly damp hinged cover angle
        const targetAngle = coverOpenRef.current ? -1.42 : 0;
        purifier.hingePivot.rotation.x = THREE.MathUtils.damp(
          purifier.hingePivot.rotation.x,
          targetAngle,
          8,
          delta
        );

        // Curious calico cat subtle idle motion
        calico.headGroup.rotation.x = -0.32 + Math.sin(elapsed * 1.4) * 0.04;
        calico.headGroup.rotation.z = Math.sin(elapsed * 0.9) * 0.05;
        calico.tailGroup.rotation.z = Math.sin(elapsed * 2.1) * 0.12;

        // Smooth camera preset interpolation
        if (presetDirtyRef.current) {
          if (camPresetRef.current === 'default') {
            _targetCamPos.set(2.45, 2.35, 3.85);
            _targetCtrl.set(0.32, 1.25, 0.15);
          } else if (camPresetRef.current === 'front') {
            _targetCamPos.set(-0.45, 2.1, 3.35);
            _targetCtrl.set(-0.45, 1.55, 0.65);
          } else {
            _targetCamPos.set(1.95, 1.3, 2.25);
            _targetCtrl.set(0.45, 0.95, 0.45);
          }
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 6, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 6, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 6, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetCtrl.x, 6, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetCtrl.y, 6, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetCtrl.z, 6, delta);
          if (camera.position.distanceTo(_targetCamPos) < 0.02) {
            presetDirtyRef.current = false;
          }
        }

        controls.update();
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          timerId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
      io.disconnect();
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      shadowTex.dispose();
      purifier.panelCanvasTex.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-neutral-200/90 bg-white shadow-sm">
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-3.5 text-xs">
        <div className="flex items-center gap-2 text-neutral-500">
          <span className="font-semibold text-[#1A1A1A]">실시간 3D 제품 뷰어</span>
          <span aria-hidden="true">·</span>
          <span>드래그하여 360° 회전</span>
        </div>
        <span className="font-mono-tabular font-semibold text-[#2563EB]">
          {coverOpen ? 'SHIELD OPEN' : 'LOCKED'}
        </span>
      </div>

      {/* 3D WebGL Canvas Container */}
      <div className="relative h-[380px] sm:h-[420px] w-full bg-[#F3F5F8]">
        {webglError ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-neutral-600">
            WebGL 3D 뷰어를 초기화할 수 없는 환경입니다. 아래 작동 시뮬레이터를 이용해주세요.
          </div>
        ) : (
          <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        )}

        {/* Compact Bottom Control Bar (Solid surface, zero backdrop-blur over WebGL) */}
        <div className="absolute bottom-3 left-1/2 z-10 flex w-[94%] -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-200/95 bg-white/95 px-3 py-2 shadow-sm">
          <div className="flex items-center gap-1">
            <Camera className="mr-1 h-3.5 w-3.5 text-neutral-500 shrink-0" />
            {(
              [
                { id: 'default', label: '전체 3D' },
                { id: 'front', label: '터치부' },
                { id: 'cat', label: '삼색냥' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  camPreset === p.id
                    ? 'bg-[#1A1A1A] text-white'
                    : 'text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCoverOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              coverOpen
                ? 'bg-neutral-900 text-white hover:bg-neutral-800'
                : 'bg-[#2563EB] text-white hover:bg-blue-700'
            }`}
          >
            {coverOpen ? (
              <>
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>3D 커버 닫기</span>
              </>
            ) : (
              <>
                <LockOpen className="h-3.5 w-3.5 shrink-0" />
                <span>3D 커버 열어보기</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. 3D EXPLODED-VIEW ANATOMY DIAGRAM (ON-DEMAND RENDERING)
 * ============================================================================ */
export function Anatomy3DViewport({
  activeLayer,
  onSelectLayer,
}: {
  activeLayer: number;
  onSelectLayer: (id: number) => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [explodeFactor, setExplodeFactor] = useState<number>(0.75);
  const [webglError, setWebglError] = useState(false);

  const activeLayerRef = useRef(activeLayer);
  const explodeRef = useRef(explodeFactor);
  const requestRenderRef = useRef<() => void>(() => {});
  const onSelectLayerRef = useRef(onSelectLayer);

  useEffect(() => {
    onSelectLayerRef.current = onSelectLayer;
  }, [onSelectLayer]);

  useEffect(() => {
    activeLayerRef.current = activeLayer;
    requestRenderRef.current();
  }, [activeLayer]);

  useEffect(() => {
    explodeRef.current = explodeFactor;
    requestRenderRef.current();
  }, [explodeFactor]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    let scene: THREE.Scene;

    try {
      const created = createRendererWithStudio(container, isSoftwareGl, 0xf8fafc);
      renderer = created.renderer;
      scene = created.scene;
    } catch {
      setWebglError(true);
      return;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 500) / (container.clientHeight || 380),
      0.1,
      30
    );
    camera.position.set(2.4, 2.15, 2.75);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.35, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.0;
    controls.maxDistance = 5.5;
    controls.enablePan = false;

    // Ground Grid Pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 0.08, 40),
      new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.75 })
    );
    pedestal.position.set(0, -0.3, 0);
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Layer 3: Bottom Non-slip Nano Gel Pad Frame
    const layer3Group = new THREE.Group();
    const outerPadShape = createRoundedBoxShape(1.9, 0.74, 0.1);
    const holePadPath = new THREE.Path();
    holePadPath.moveTo(-0.78, -0.22);
    holePadPath.lineTo(0.78, -0.22);
    holePadPath.lineTo(0.78, 0.22);
    holePadPath.lineTo(-0.78, 0.22);
    holePadPath.closePath();
    outerPadShape.holes.push(holePadPath);

    const padGeo = new THREE.ExtrudeGeometry(outerPadShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    padGeo.rotateX(Math.PI / 2);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.45,
      metalness: 0.1,
    });
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.castShadow = true;
    padMesh.userData.layerId = 3;
    layer3Group.add(padMesh);
    scene.add(layer3Group);

    // Layer 2: Auto-Return Damper Hinge & Magnetic Rail
    const layer2Group = new THREE.Group();
    const hingeMetalMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.25,
      metalness: 0.85,
    });
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.84, 20), hingeMetalMat);
    spine.rotation.z = Math.PI / 2;
    spine.position.set(0, 0, -0.34);
    spine.userData.layerId = 2;
    layer2Group.add(spine);

    [-0.55, 0.55].forEach((cx) => {
      const damper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.26, 20),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3, metalness: 0.5 })
      );
      damper.rotation.z = Math.PI / 2;
      damper.position.set(cx, 0, -0.34);
      damper.userData.layerId = 2;
      layer2Group.add(damper);
    });

    const magRail = new THREE.Mesh(
      new THREE.BoxGeometry(1.82, 0.045, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.3, metalness: 0.4 })
    );
    magRail.position.set(0, 0, 0.32);
    magRail.userData.layerId = 2;
    layer2Group.add(magRail);
    scene.add(layer2Group);

    // Layer 1: 0.8mm Crystal-Clear Polycarbonate Shield
    const layer1Group = new THREE.Group();
    const pcShape = createRoundedBoxShape(1.94, 0.78, 0.1);
    const pcGeo = new THREE.ExtrudeGeometry(pcShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    pcGeo.rotateX(Math.PI / 2);
    const pcMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.86,
      transparent: true,
      opacity: isSoftwareGl ? 0.42 : 1,
      ior: 1.52,
      thickness: 0.1,
      depthWrite: false,
    });
    const pcMesh = new THREE.Mesh(pcGeo, pcMat);
    pcMesh.renderOrder = 4;
    pcMesh.userData.layerId = 1;
    layer1Group.add(pcMesh);

    const lipTex = createShieldLabelTexture(maxAniso);
    const lipMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.86, 0.045, 0.065),
      new THREE.MeshStandardMaterial({ map: lipTex, roughness: 0.25 })
    );
    lipMesh.position.set(0, -0.02, 0.34);
    lipMesh.userData.layerId = 1;
    layer1Group.add(lipMesh);
    scene.add(layer1Group);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster for clicking layers in 3D
    const raycaster = new THREE.Raycaster();
    const clickTargets = [padMesh, spine, magRail, pcMesh, lipMesh];
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return; // Was an orbit drag, not click
      const rect = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(clickTargets, false);
      if (hits.length > 0) {
        const lid = hits[0].object.userData.layerId as number | undefined;
        if (lid) onSelectLayerRef.current(lid);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let frameId = 0;
    let timerId = 0;
    let lastTime = performance.now();

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const delta = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        const gap = 0.08 + explodeRef.current * 0.56;
        const l1TargetY = gap * 2 + (activeLayerRef.current === 1 ? 0.08 : 0);
        const l2TargetY = gap + (activeLayerRef.current === 2 ? 0.05 : 0);
        const l3TargetY = activeLayerRef.current === 3 ? 0.04 : 0;

        layer1Group.position.y = THREE.MathUtils.damp(layer1Group.position.y, l1TargetY, 9, delta);
        layer2Group.position.y = THREE.MathUtils.damp(layer2Group.position.y, l2TargetY, 9, delta);
        layer3Group.position.y = THREE.MathUtils.damp(layer3Group.position.y, l3TargetY, 9, delta);

        // Highlight active layer emissive tint subtly
        pcMat.emissive.setHex(activeLayerRef.current === 1 ? 0x2563eb : 0x000000);
        pcMat.emissiveIntensity = activeLayerRef.current === 1 ? 0.18 : 0;
        hingeMetalMat.emissive.setHex(activeLayerRef.current === 2 ? 0x2563eb : 0x000000);
        hingeMetalMat.emissiveIntensity = activeLayerRef.current === 2 ? 0.25 : 0;
        padMat.emissive.setHex(activeLayerRef.current === 3 ? 0x2563eb : 0x000000);
        padMat.emissiveIntensity = activeLayerRef.current === 3 ? 0.22 : 0;

        const settling =
          Math.abs(layer1Group.position.y - l1TargetY) > 0.002 ||
          Math.abs(layer2Group.position.y - l2TargetY) > 0.002 ||
          Math.abs(layer3Group.position.y - l3TargetY) > 0.002;

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || settling) requestRender();
        };

        if (isSoftwareGl) {
          scheduleAfterDraw(renderer, done, (id) => {
            timerId = id;
          });
        } else {
          done();
        }
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      }
    });
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      lipTex.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="rounded-3xl border border-neutral-200/90 bg-white p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-4 text-xs text-neutral-500">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1A1A1A]">
          <Layers className="h-4 w-4 text-[#2563EB]" />
          <span>3D 인터랙티브 분해 조립도</span>
        </span>
        <span className="font-mono-tabular">클릭 및 드래그 탐색</span>
      </div>

      <div className="relative mt-4 h-[330px] sm:h-[360px] w-full overflow-hidden rounded-2xl bg-[#F8FAFC]">
        {webglError ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-neutral-600">
            WebGL 3D 분해도를 표시할 수 없습니다. 우측 레이어 카드를 확인해주세요.
          </div>
        ) : (
          <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        )}
      </div>

      {/* Exploded-View Separation Slider */}
      <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-neutral-200/80 bg-[#F8F9FA] px-4 py-3">
        <label htmlFor="explode-slider" className="text-xs font-semibold text-[#1A1A1A] whitespace-nowrap">
          3D 레이어 분해 간격
        </label>
        <input
          id="explode-slider"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={explodeFactor}
          onChange={(e) => setExplodeFactor(parseFloat(e.target.value))}
          className="h-1.5 w-full max-w-[200px] accent-[#2563EB] cursor-pointer"
        />
        <span className="font-mono-tabular text-xs font-semibold text-[#2563EB] w-10 text-right">
          {Math.round(explodeFactor * 100)}%
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. 3D LIVE INTERACTIVE PURIFIER SIMULATOR
 * ============================================================================ */
export function Simulator3DViewport({
  shieldInstalled,
  shieldOpen,
  activeMode,
  actorAnim,
  isDispensingClean,
  floorSpilled,
  cupFillLevel,
  isDanger,
  onPanelButtonClick,
}: {
  shieldInstalled: boolean;
  shieldOpen: boolean;
  activeMode: WaterMode;
  actorAnim: ActorAnimation;
  isDispensingClean: boolean;
  floorSpilled: boolean;
  cupFillLevel: number;
  isDanger: boolean;
  onPanelButtonClick: (action: WaterMode | 'dispense') => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const stateRef = useRef({
    shieldInstalled,
    shieldOpen,
    activeMode,
    actorAnim,
    isDispensingClean,
    floorSpilled,
    cupFillLevel,
    isDanger,
  });
  const panelClickRef = useRef(onPanelButtonClick);
  const resetCamRef = useRef<() => void>(() => {});
  const animTimerRef = useRef(0);

  useEffect(() => {
    panelClickRef.current = onPanelButtonClick;
  }, [onPanelButtonClick]);

  useEffect(() => {
    const prevActor = stateRef.current.actorAnim;
    stateRef.current = {
      shieldInstalled,
      shieldOpen,
      activeMode,
      actorAnim,
      isDispensingClean,
      floorSpilled,
      cupFillLevel,
      isDanger,
    };
    if (actorAnim !== 'none' && actorAnim !== prevActor) {
      animTimerRef.current = 0;
    }
  }, [
    shieldInstalled,
    shieldOpen,
    activeMode,
    actorAnim,
    isDispensingClean,
    floorSpilled,
    cupFillLevel,
    isDanger,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    let scene: THREE.Scene;

    try {
      const created = createRendererWithStudio(container, isSoftwareGl, 0xf3f5f8);
      renderer = created.renderer;
      scene = created.scene;
    } catch {
      setWebglError(true);
      return;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 600) / (container.clientHeight || 440),
      0.1,
      35
    );
    camera.position.set(1.35, 2.3, 3.65);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.18, 0.35);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.2;
    controls.maxDistance = 6.2;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.enablePan = false;

    resetCamRef.current = () => {
      camera.position.set(1.35, 2.3, 3.65);
      controls.target.set(0, 1.18, 0.35);
      controls.update();
    };

    // Countertop Surface
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xe8ecf1,
      roughness: 0.72,
      metalness: 0.02,
    });
    const counter = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 0.16, 48), floorMat);
    counter.position.set(0, -0.08, 0.2);
    counter.receiveShadow = true;
    scene.add(counter);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Purifier Rig
    const purifier = build3DPurifier(isSoftwareGl, maxAniso);
    scene.add(purifier.root);

    // Ground Contact Shadow
    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.8),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.004, 0.15);
    scene.add(shadowPlane);

    // 3D Cat Paw Actor
    const catPaw = build3DCatPaw(maxAniso);
    catPaw.visible = false;
    scene.add(catPaw);

    // 3D Human Finger Actor
    const finger = build3DFinger();
    finger.visible = false;
    scene.add(finger);

    // Blue Shield Deflection Shockwave Ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 32), ringMat);
    shockRing.position.set(0.45, 1.93, 0.86);
    shockRing.rotation.x = -0.22;
    scene.add(shockRing);

    // Clean Dispense Water Stream
    const streamMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.12,
      transparent: true,
      opacity: 0.85,
    });
    const cleanStream = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.65, 16), streamMat);
    cleanStream.position.set(0, 0.78, 0.84);
    cleanStream.visible = false;
    scene.add(cleanStream);

    // Overflow Spill Stream + Counter Puddle + Scattered 3D Ice Cubes
    const spillStream = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.05, 1.15, 16), streamMat);
    spillStream.position.set(0, 0.58, 0.96);
    spillStream.visible = false;
    scene.add(spillStream);

    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
    });
    const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.82, 0.014, 36), puddleMat);
    puddle.position.set(0, 0.012, 1.28);
    puddle.scale.set(0.1, 1, 0.1);
    puddle.visible = false;
    scene.add(puddle);

    const iceGeo = new THREE.BoxGeometry(0.095, 0.095, 0.095);
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
    });
    const iceCubes: THREE.Mesh[] = [];
    const iceOffsets = [
      { x: -0.28, z: 1.24, r: 0.4 },
      { x: 0.22, z: 1.38, r: -0.5 },
      { x: -0.06, z: 1.46, r: 0.8 },
      { x: 0.36, z: 1.18, r: 0.2 },
    ];
    iceOffsets.forEach((o) => {
      const cube = new THREE.Mesh(iceGeo, iceMat);
      cube.position.set(o.x, 0.052, o.z);
      cube.rotation.set(o.r, o.r * 1.3, 0.2);
      cube.castShadow = true;
      cube.visible = false;
      scene.add(cube);
      iceCubes.push(cube);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycast directly onto 3D touch panel buttons
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(purifier.hitButtons, false);
      if (hits.length > 0) {
        const action = hits[0].object.userData.action as WaterMode | 'dispense';
        panelClickRef.current(action);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    let lastPanelSignature = '';
    let frameId = 0;
    let timerId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const st = stateRef.current;

      if (isVisible) {
        // Update touch panel CanvasTexture only when state changes
        const sig = `${st.activeMode}-${st.isDanger}-${st.isDispensingClean}`;
        if (sig !== lastPanelSignature) {
          lastPanelSignature = sig;
          drawTouchPanel(purifier.panelCtx, st.activeMode, st.isDanger, st.isDispensingClean);
          purifier.panelCanvasTex.needsUpdate = true;
        }

        // Toggle shield visibility
        purifier.shieldGroup.visible = st.shieldInstalled;

        // Smooth hinge open/close + subtle bounce on block
        animTimerRef.current += delta;
        const t = animTimerRef.current;

        let targetHinge = st.shieldOpen ? -1.45 : 0;
        if (st.actorAnim === 'cat-blocked' && t < 0.45) {
          targetHinge = Math.sin(t * 24) * 0.06;
        }
        purifier.hingePivot.rotation.x = THREE.MathUtils.damp(
          purifier.hingePivot.rotation.x,
          targetHinge,
          12,
          delta
        );

        // Purifier alert shake on spill
        if (st.isDanger && st.actorAnim === 'cat-spill' && t < 0.5) {
          purifier.root.position.x = Math.sin(t * 45) * 0.035;
        } else {
          purifier.root.position.x = THREE.MathUtils.damp(purifier.root.position.x, 0, 12, delta);
        }

        // Cup fill level
        const targetFill = Math.max(0.15, st.cupFillLevel / 100);
        purifier.cupWaterMesh.scale.y = THREE.MathUtils.damp(
          purifier.cupWaterMesh.scale.y,
          targetFill,
          5,
          delta
        );
        purifier.cupWaterMesh.position.y = 0.22 + (0.36 * purifier.cupWaterMesh.scale.y) / 2;

        // Actor animations (Cat Paw / Human Finger)
        if (st.actorAnim === 'cat-blocked' || st.actorAnim === 'cat-spill') {
          catPaw.visible = true;
          finger.visible = false;
          const p = Math.min(t / 1.05, 1);
          const tapCurve = Math.sin(p * Math.PI);
          const targetZ = st.actorAnim === 'cat-blocked' ? 0.87 : 0.77;
          catPaw.position.set(0.45 + (1 - tapCurve) * 0.35, 1.94 + (1 - tapCurve) * 0.3, THREE.MathUtils.lerp(1.45, targetZ, tapCurve));
          catPaw.rotation.set(0.85, -0.15, -0.18);
        } else if (st.actorAnim === 'human-dispense') {
          catPaw.visible = false;
          finger.visible = true;
          const p = Math.min(t / 1.0, 1);
          const tapCurve = Math.sin(p * Math.PI);
          finger.position.set(0.46, 1.9 + (1 - tapCurve) * 0.25, THREE.MathUtils.lerp(1.38, 0.8, tapCurve));
          finger.rotation.set(0.95, 0, 0);
        } else {
          catPaw.visible = false;
          finger.visible = false;
        }

        // Shield deflection shockwave ring
        if (st.actorAnim === 'cat-blocked' && t < 0.75) {
          const s = 1 + t * 4.2;
          shockRing.scale.set(s, s, 1);
          ringMat.opacity = Math.max(0, 0.9 - t * 1.3);
        } else {
          ringMat.opacity = 0;
        }

        // Water streams & Floor puddle
        cleanStream.visible = st.isDispensingClean;
        spillStream.visible = st.floorSpilled && st.actorAnim === 'cat-spill';

        if (st.floorSpilled) {
          puddle.visible = true;
          puddle.scale.x = THREE.MathUtils.damp(puddle.scale.x, 1.05, 4, delta);
          puddle.scale.z = THREE.MathUtils.damp(puddle.scale.z, 0.95, 4, delta);
          iceCubes.forEach((c) => {
            c.visible = true;
          });
        } else {
          puddle.visible = false;
          puddle.scale.set(0.1, 1, 0.1);
          iceCubes.forEach((c) => {
            c.visible = false;
          });
        }

        controls.update();
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          timerId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
      io.disconnect();
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      shadowTex.dispose();
      purifier.panelCanvasTex.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-neutral-200/90 bg-[#F3F5F8]">
      <div className="flex items-center justify-between border-b border-neutral-200/80 bg-white px-4 py-2.5 text-xs">
        <span className="font-semibold text-[#1A1A1A]">
          3D 터치 패널 직접 클릭 · 드래그 회전 지원
        </span>
        <button
          type="button"
          onClick={() => resetCamRef.current()}
          className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-[#F8F9FA] px-2.5 py-1 text-[11px] font-semibold text-neutral-700 hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3 w-3 shrink-0" />
          <span>시점 리셋</span>
        </button>
      </div>

      <div className="h-[390px] sm:h-[430px] w-full">
        {webglError ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-neutral-600">
            WebGL 3D 시뮬레이터를 불러올 수 없습니다. 좌측 버튼을 눌러 상태 피드백을 확인해주세요.
          </div>
        ) : (
          <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        )}
      </div>
    </div>
  );
}
