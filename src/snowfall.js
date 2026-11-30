import * as THREE from "three/webgpu";

function createFlakeTexture() {
  const flakeCanvas = document.createElement("canvas");
  flakeCanvas.width = 64;
  flakeCanvas.height = 64;
  const context = flakeCanvas.getContext("2d");
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.3, "rgba(255,255,255,0.7)");
  gradient.addColorStop(0.65, "rgba(255,255,255,0.2)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);

  const flakeTexture = new THREE.CanvasTexture(flakeCanvas);
  flakeTexture.colorSpace = THREE.SRGBColorSpace;
  flakeTexture.needsUpdate = true;
  return flakeTexture;
}

function createLayer({ count, size, opacity, map, area }) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.layers.set(1);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;

  const speeds = new Float32Array(count);
  const drifts = new Float32Array(count);
  const scales = new Float32Array(count);
  const positions = new Float32Array(count * 3);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * area.x;
    positions[i * 3 + 1] = (Math.random() - 0.5) * area.y;
    positions[i * 3 + 2] = -Math.random() * area.z - 1.5;
    speeds[i] = 0.35 + Math.random() * 1.25;
    drifts[i] = (Math.random() - 0.5) * 0.55;
    scales[i] = size * (0.55 + Math.random() * 0.9);

    dummy.position.set(
      positions[i * 3],
      positions[i * 3 + 1],
      positions[i * 3 + 2],
    );
    dummy.scale.setScalar(scales[i]);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
  mesh.userData = { speeds, drifts, scales, positions, area, size, dummy };
  return mesh;
}

function respawn(positions, index, area) {
  positions[index] = (Math.random() - 0.5) * area.x;
  positions[index + 1] = area.y * 0.5;
  positions[index + 2] = -Math.random() * area.z - 1.5;
}

function updateLayer(mesh, elapsedTime, delta, speedScale) {
  const { speeds, drifts, scales, positions, area, dummy } = mesh.userData;
  const halfY = area.y * 0.5;
  const count = speeds.length;

  for (let i = 0; i < count; i++) {
    const index = i * 3;
    positions[index] +=
      (Math.sin(elapsedTime * 0.7 + i) * 0.35 + drifts[i]) * delta;
    positions[index + 1] -= speeds[i] * speedScale * delta;

    if (positions[index + 1] < -halfY) {
      respawn(positions, index, area);
    }

    if (Math.abs(positions[index]) > area.x * 0.55) {
      positions[index] = (Math.random() - 0.5) * area.x;
    }

    dummy.position.set(
      positions[index],
      positions[index + 1],
      positions[index + 2],
    );
    dummy.scale.setScalar(scales[i]);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
}

function applyLayerStyle(mesh, size, opacity) {
  const { scales, positions, dummy } = mesh.userData;
  const count = scales.length;
  const previous = mesh.userData.size || size;
  const ratio = previous > 0 ? size / previous : 1;

  mesh.userData.size = size;
  mesh.material.opacity = opacity;

  for (let i = 0; i < count; i++) {
    scales[i] *= ratio;
    dummy.position.set(
      positions[i * 3],
      positions[i * 3 + 1],
      positions[i * 3 + 2],
    );
    dummy.scale.setScalar(scales[i]);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Soft falling flakes that follow the camera so they stay in frame.
 * Uses InstancedMesh planes for reliable WebGPU rendering.
 * Layer 1 keeps them out of the snow depth pass.
 */
export function createSnowfall(scene, camera) {
  const map = createFlakeTexture();
  const group = new THREE.Group();
  group.name = "snowfall";
  scene.add(group);

  const params = {
    enabled: true,
    speed: 1,
    fineCount: 700,
    fineSize: 0.05,
    fineOpacity: 0.9,
    bokehCount: 35,
    bokehSize: 0.35,
    bokehOpacity: 0.28,
  };

  let layers = [];

  function rebuild() {
    for (const layer of layers) {
      group.remove(layer);
      layer.geometry.dispose();
      layer.material.dispose();
    }

    layers = [
      createLayer({
        count: Math.max(1, Math.floor(params.fineCount)),
        size: params.fineSize,
        opacity: params.fineOpacity,
        map,
        area: { x: 16, y: 12, z: 18 },
      }),
      createLayer({
        count: Math.max(1, Math.floor(params.bokehCount)),
        size: params.bokehSize,
        opacity: params.bokehOpacity,
        map,
        area: { x: 12, y: 10, z: 12 },
      }),
    ];

    for (const layer of layers) {
      group.add(layer);
    }

    group.visible = params.enabled;
  }

  rebuild();

  return {
    params,
    group,
    rebuild,
    applyStyle() {
      if (layers[0]) {
        applyLayerStyle(layers[0], params.fineSize, params.fineOpacity);
      }
      if (layers[1]) {
        applyLayerStyle(layers[1], params.bokehSize, params.bokehOpacity);
      }
      group.visible = params.enabled;
    },
    update(elapsedTime, delta) {
      group.position.copy(camera.position);
      group.quaternion.copy(camera.quaternion);

      if (!params.enabled) return;
      for (const layer of layers) {
        updateLayer(layer, elapsedTime, delta, params.speed);
      }
    },
  };
}
