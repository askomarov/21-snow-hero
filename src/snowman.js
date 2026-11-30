import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  DRACOLoader,
  DRACO_GLTF_CONFIG,
} from "three/addons/loaders/DRACOLoader.js";

/**
 * Load the snowman onto a parent (e.g. slope) with inspector transforms.
 */
export async function createSnowman(
  parent,
  { loadingManager, inspector } = {},
) {
  const dracoLoader = new DRACOLoader(loadingManager);
  dracoLoader.setDecoderPath(DRACO_GLTF_CONFIG);

  const gltfLoader = new GLTFLoader(loadingManager);
  gltfLoader.setDRACOLoader(dracoLoader);

  const gltf = await gltfLoader.loadAsync("./snowman-02.glb");
  const snowman = gltf.scene;

  snowman.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
      object.material.shadowSide = THREE.FrontSide;
    }
  });

  const params = {
    scale: 1.4,
    x: -6.25,
    y: -0.2,
    z: -1.85,
    rotationX: 0,
    rotationY: 0.21,
    rotationZ: 0,
  };

  function applyTransform() {
    snowman.scale.setScalar(1);
    snowman.position.set(0, 0, 0);
    snowman.rotation.set(0, 0, 0);
    snowman.updateMatrixWorld(true);

    const size = new THREE.Box3()
      .setFromObject(snowman)
      .getSize(new THREE.Vector3());
    const targetHeight = 1.8 * params.scale;
    snowman.scale.setScalar(targetHeight / Math.max(size.y, 1e-5));
    snowman.rotation.set(params.rotationX, params.rotationY, params.rotationZ);
    snowman.updateMatrixWorld(true);

    const grounded = new THREE.Box3().setFromObject(snowman);
    snowman.position.set(params.x, params.y - grounded.min.y, params.z);
  }

  applyTransform();
  parent.add(snowman);

  if (inspector) {
    const gui = inspector.createParameters("Snowman");
    gui.add(params, "scale", 0.2, 4, 0.05).onChange(applyTransform);
    gui.add(params, "x", -10, 10, 0.05).onChange(applyTransform);
    gui.add(params, "y", -2, 3, 0.05).onChange(applyTransform);
    gui.add(params, "z", -10, 10, 0.05).onChange(applyTransform);
    gui
      .add(params, "rotationX", -Math.PI, Math.PI, 0.01)
      .name("rotX")
      .onChange(applyTransform);
    gui
      .add(params, "rotationY", -Math.PI, Math.PI, 0.01)
      .name("rotY")
      .onChange(applyTransform);
    gui
      .add(params, "rotationZ", -Math.PI, Math.PI, 0.01)
      .name("rotZ")
      .onChange(applyTransform);
  }

  return {
    params,
    snowman,
    applyTransform,
    setWireframe(value) {
      snowman.traverse((object) => {
        if (object.isMesh) {
          object.material.wireframe = value;
        }
      });
    },
  };
}
