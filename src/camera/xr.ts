import * as THREE from 'three';

export interface XRModeOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: { enabled: boolean; target: THREE.Vector3; update: () => void };
  explorer?: {
    active: boolean;
    position: THREE.Vector3;
    groundY: (x: number, z: number) => number;
    moveAt: (x: number, z: number, dx: number, dz: number, heading: number, radius?: number) => { x: number; z: number; blocked: boolean };
    stop: () => void;
  } | null;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  ui?: { setVR?: (on: boolean) => void; hint?: (msg: string, ms?: number) => void } | null;
  onToggle?: (active: boolean) => void;
}

const DEADZONE = 0.16;
const WALK_SPEED_MPS = 5.6;
const SNAP_ANGLE_RAD = Math.PI / 6;
const SNAP_HIGH = 0.65;
const SNAP_LOW = 0.25;
const STICK_ELEVATE_MPS = 14;

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function buildControllerMesh(): THREE.Group {
  const grp = new THREE.Group();
  const rayGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -4.5),
  ]);
  const rayMat = new THREE.LineBasicMaterial({ color: 0xe6c37a, transparent: true, opacity: 0.68 });
  const ray = new THREE.Line(rayGeo, rayMat);
  grp.add(ray);

  const gripGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.13, 10);
  gripGeo.rotateX(Math.PI * 0.42);
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x262529, roughness: 0.52, metalness: 0.25 });
  const grip = new THREE.Mesh(gripGeo, gripMat);
  grip.position.set(0, -0.015, 0.03);
  grp.add(grip);

  const ringGeo = new THREE.TorusGeometry(0.026, 0.004, 8, 18);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.35, metalness: 0.55 });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.set(0, 0.008, -0.045);
  grp.add(ring);
  return grp;
}

export function createXRMode({ renderer, scene, camera, controls, explorer, bounds, ui, onToggle }: XRModeOptions) {
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');

  const dolly = new THREE.Group();
  dolly.name = 'vr-dolly';
  scene.add(dolly);

  for (let i = 0; i < 2; i++) {
    const controller = renderer.xr.getController(i);
    controller.add(buildControllerMesh());
    dolly.add(controller);
  }

  let session: XRSession | null = null;
  let supported = false;
  let snapReady = true;
  let altitudeOffset = 0;

  const savedCamPos = new THREE.Vector3();
  const savedTarget = new THREE.Vector3();
  let savedControlsEnabled = true;

  const vrButton = document.getElementById('btn-vr') as HTMLButtonElement | null;

  function groundHeight(x: number, z: number): number {
    return explorer ? explorer.groundY(x, z) : 2.6;
  }

  function handleSessionEnd() {
    if (session) {
      session.removeEventListener('end', handleSessionEnd);
      session = null;
    }
    if (camera.parent === dolly) {
      scene.add(camera);
    }
    camera.position.copy(savedCamPos);
    controls.target.copy(savedTarget);
    controls.enabled = savedControlsEnabled;
    controls.update();
    document.body.classList.remove('vr');
    ui?.setVR?.(false);
    onToggle?.(false);
  }

  async function enterVR() {
    const xrApi = navigator.xr;
    if (!xrApi || session) return;
    try {
      const nextSession = await xrApi.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      session = nextSession;
      nextSession.addEventListener('end', handleSessionEnd);

      savedCamPos.copy(camera.position);
      savedTarget.copy(controls.target);
      savedControlsEnabled = controls.enabled;

      if (explorer?.active) {
        const pos = explorer.position;
        explorer.stop();
        dolly.position.set(pos.x, groundHeight(pos.x, pos.z), pos.z);
        altitudeOffset = 0;
      } else {
        const x = THREE.MathUtils.clamp(camera.position.x, bounds.minX, bounds.maxX);
        const z = THREE.MathUtils.clamp(camera.position.z, bounds.minZ, bounds.maxZ);
        const gy = groundHeight(x, z);
        const curAlt = Math.max(0, camera.position.y - gy);
        altitudeOffset = curAlt > 3 ? curAlt : 0;
        dolly.position.set(x, gy + altitudeOffset, z);
      }

      camera.getWorldDirection(_forward);
      dolly.rotation.set(0, Math.atan2(-_forward.x, -_forward.z), 0);

      controls.enabled = false;
      dolly.add(camera);
      camera.position.set(0, 0, 0);
      camera.rotation.set(0, 0, 0);

      await renderer.xr.setSession(nextSession);
      document.body.classList.add('vr');
      ui?.setVR?.(true);
      onToggle?.(true);
    } catch (err) {
      console.warn('[hue] WebXR start failed', err);
      session = null;
    }
  }

  async function exitVR() {
    if (!session) return;
    try {
      await session.end();
    } catch {
      handleSessionEnd();
    }
  }

  function toggle() {
    if (session) void exitVR();
    else void enterVR();
  }

  if (typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr?.isSessionSupported) {
    navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
      supported = ok;
      if (vrButton && ok) {
        vrButton.hidden = false;
        vrButton.addEventListener('click', toggle);
      }
    }).catch(() => {});
  }

  function update(dt: number) {
    if (!renderer.xr.isPresenting) return;
    const activeSession = renderer.xr.getSession();
    if (!activeSession) return;

    let moveX = 0;
    let moveZ = 0;
    let turnX = 0;
    let elevY = 0;

    for (const source of activeSession.inputSources) {
      const gp = source.gamepad;
      if (!gp || !gp.axes.length) continue;
      const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
      const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];

      if (source.handedness === 'left') {
        if (Math.abs(ax) > DEADZONE) moveX = ax;
        if (Math.abs(ay) > DEADZONE) moveZ = ay;
      } else if (source.handedness === 'right') {
        if (Math.abs(ax) > DEADZONE) turnX = ax;
        if (Math.abs(ay) > DEADZONE) elevY = -ay;
      } else if (moveX === 0 && moveZ === 0) {
        if (Math.abs(ax) > DEADZONE) moveX = ax;
        if (Math.abs(ay) > DEADZONE) moveZ = ay;
      }
    }

    if (snapReady && Math.abs(turnX) > SNAP_HIGH) {
      dolly.rotation.y -= Math.sign(turnX) * SNAP_ANGLE_RAD;
      snapReady = false;
    } else if (!snapReady && Math.abs(turnX) < SNAP_LOW) {
      snapReady = true;
    }

    if (Math.abs(elevY) > DEADZONE) {
      altitudeOffset = THREE.MathUtils.clamp(altitudeOffset + elevY * STICK_ELEVATE_MPS * dt, 0, 650);
    }

    if (moveX !== 0 || moveZ !== 0) {
      const xrCam = renderer.xr.getCamera();
      xrCam.getWorldQuaternion(_worldQuat);
      _euler.setFromQuaternion(_worldQuat, 'YXZ');
      const headYaw = _euler.y;
      _forward.set(-Math.sin(headYaw), 0, -Math.cos(headYaw));
      _right.set(Math.cos(headYaw), 0, -Math.sin(headYaw));

      const speed = WALK_SPEED_MPS * (1 + Math.min(8, altitudeOffset * 0.08));
      const dx = (_right.x * moveX - _forward.x * moveZ) * speed * dt;
      const dz = (_right.z * moveX - _forward.z * moveZ) * speed * dt;

      if (altitudeOffset < 2.2 && explorer) {
        const moved = explorer.moveAt(dolly.position.x, dolly.position.z, dx, dz, headYaw, 0.42);
        dolly.position.x = moved.x;
        dolly.position.z = moved.z;
      } else {
        dolly.position.x = THREE.MathUtils.clamp(dolly.position.x + dx, bounds.minX, bounds.maxX);
        dolly.position.z = THREE.MathUtils.clamp(dolly.position.z + dz, bounds.minZ, bounds.maxZ);
      }
    }

    const gy = groundHeight(dolly.position.x, dolly.position.z);
    const targetY = gy + altitudeOffset;
    dolly.position.y = THREE.MathUtils.lerp(dolly.position.y, targetY, Math.min(1, dt * 12));
  }

  return {
    get supported() { return supported; },
    get presenting() { return renderer.xr.isPresenting; },
    dolly,
    enterVR,
    exitVR,
    toggle,
    update,
  };
}
