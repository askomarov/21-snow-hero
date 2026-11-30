import * as THREE from "three/webgpu";
// import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Inspector } from "three/addons/inspector/Inspector.js";
import { SkyMesh } from "three/addons/objects/SkyMesh.js";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import {
  add,
  cross,
  deltaTime,
  instanceIndex,
  ivec2,
  min,
  mix,
  normalLocal,
  pass,
  positionLocal,
  storageTexture,
  texture,
  uniform,
  uv,
  uvec2,
  vec3,
  vec4,
} from "three/tsl";
import { Fn } from "three/tsl";
import { createSnowfall } from "./snowfall.js";
import { createTitleSnow } from "./titleSnow.js";
import { createSnowman } from "./snowman.js";
import { createMountainsBackdrop, createTreesBackdrop } from "./trees.js";

/**
 * Base
 */
// Canvas
const canvas = document.querySelector("canvas.threejs");

// Scene
const scene = new THREE.Scene();

/**
 * Loader UI
 */
const loaderEl = document.querySelector("#loader");
const loaderFillEl = document.querySelector("#loader-fill");
const loaderPercentEl = document.querySelector("#loader-percent");
const loaderBarEl = document.querySelector(".loader-bar");

let assetProgress = 0;
let rendererReady = false;

function setLoaderProgress(progress) {
  const pct = Math.round(THREE.MathUtils.clamp(progress, 0, 1) * 100);
  loaderFillEl.style.width = `${pct}%`;
  loaderPercentEl.textContent = `${pct}%`;
  loaderBarEl.setAttribute("aria-valuenow", String(pct));
}

function refreshLoaderProgress() {
  setLoaderProgress((rendererReady ? 0.2 : 0) + assetProgress * 0.8);
}

function hideLoader() {
  setLoaderProgress(1);
  loaderEl.classList.add("is-done");
  loaderEl.setAttribute("aria-busy", "false");
}

const loadingManager = new THREE.LoadingManager();
loadingManager.onProgress = (_url, loaded, total) => {
  assetProgress = total > 0 ? loaded / total : 1;
  refreshLoaderProgress();
};
loadingManager.onLoad = () => {
  assetProgress = 1;
  refreshLoaderProgress();
};

// Loaders
const textureLoader = new THREE.TextureLoader(loadingManager);
const fontLoader = new FontLoader(loadingManager);

/**
 * Sizes
 */
const sizes = {
  width: window.innerWidth,
  height: window.innerHeight,
};
let fitTitle = () => {};

window.addEventListener("resize", () => {
  // Update sizes
  sizes.width = window.innerWidth;
  sizes.height = window.innerHeight;

  // Update camera
  camera.aspect = sizes.width / sizes.height;
  camera.updateProjectionMatrix();

  // Update renderer
  renderer.setSize(sizes.width, sizes.height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  fitTitle();
});

/**
 * Cursor
 */
const raycaster = new THREE.Raycaster();
const cursor = new THREE.Vector2();
const slopePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const worldPlane = new THREE.Plane();
const intersectPoint = new THREE.Vector3();
let pointerActive = false;
window.addEventListener("pointermove", (event) => {
  pointerActive = true;
  cursor.x = (event.clientX / sizes.width) * 2 - 1;
  cursor.y = -(event.clientY / sizes.height) * 2 + 1;
});

/**
 * Camera
 */
// Base camera
const camera = new THREE.PerspectiveCamera(
  34,
  sizes.width / sizes.height,
  0.1,
  100,
);
camera.position.set(-12.1, 2.45, 9.6);
camera.lookAt(0, 1.05, -1.5);
camera.layers.enableAll();
scene.add(camera);

// Controls
// const controls = new OrbitControls(camera, canvas);
// controls.target.set(0, 1.05, -1.5);
// controls.enableDamping = true;
// controls.minPolarAngle = 0.2;
// controls.maxPolarAngle = Math.PI * 0.48;
// controls.minDistance = 4;
// controls.maxDistance = 28;

/**
 * Renderer
 */
const renderer = new THREE.WebGPURenderer({
  canvas: canvas,
  antialias: true,
});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setSize(sizes.width, sizes.height);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x111111);
renderer.inspector = new Inspector();
if (!new URLSearchParams(window.location.search).has("debug")) {
  renderer.inspector.setVisible(false);
}
await renderer.init();
rendererReady = true;
refreshLoaderProgress();

/**
 * Post processing
 */
const renderPipeline = new THREE.RenderPipeline(renderer);
const scenePass = pass(scene, camera);
const scenePassColor = scenePass.getTextureNode("output");
const bloomPass = bloom(scenePassColor);
bloomPass.threshold.value = 0;
bloomPass.strength.value = 0.05;

renderPipeline.outputNode = scenePassColor.add(bloomPass);

const bloomGui = renderer.inspector.createParameters("Bloom").close();
bloomGui.add(bloomPass.threshold, "value", 0, 2, 0.01).name("threshold");
bloomGui.add(bloomPass.strength, "value", 0, 2, 0.01).name("strength");

/**
 * Sky
 */
const sky = new SkyMesh();
sky.scale.setScalar(1000);
scene.add(sky);
const effectController = {
  turbidity: 0.4,
  rayleigh: 0.025,
  mieCoefficient: 0.012,
  mieDirectionalG: 0.38,
  elevation: 14.5,
  azimuth: 138.9,
  cloudCoverage: 0,
  cloudDensity: 0.4,
  cloudElevation: 0.5,
};

const sun = new THREE.Vector3();

function skyChanged() {
  sky.turbidity.value = effectController.turbidity;
  sky.rayleigh.value = effectController.rayleigh;
  sky.mieCoefficient.value = effectController.mieCoefficient;
  sky.mieDirectionalG.value = effectController.mieDirectionalG;
  sky.cloudCoverage.value = effectController.cloudCoverage;
  sky.cloudDensity.value = effectController.cloudDensity;
  sky.cloudElevation.value = effectController.cloudElevation;

  const phi = THREE.MathUtils.degToRad(90 - effectController.elevation);
  const theta = THREE.MathUtils.degToRad(effectController.azimuth);

  sun.setFromSphericalCoords(1, phi, theta);

  sky.sunPosition.value.copy(sun);
}

skyChanged();

// Debug
const skyGui = renderer.inspector.createParameters("Sky").close();

skyGui.add(effectController, "turbidity", 0.0, 20.0, 0.1).onChange(skyChanged);
skyGui.add(effectController, "rayleigh", 0.0, 4, 0.001).onChange(skyChanged);
skyGui
  .add(effectController, "mieCoefficient", 0.0, 0.1, 0.001)
  .onChange(skyChanged);
skyGui
  .add(effectController, "mieDirectionalG", 0.0, 1, 0.001)
  .onChange(skyChanged);
skyGui.add(effectController, "elevation", 0, 90, 0.1).onChange(skyChanged);
skyGui.add(effectController, "azimuth", -180, 180, 0.1).onChange(skyChanged);

/**
 * Lights
 */
const directionalLight = new THREE.DirectionalLight(0xffffff, 6);
directionalLight.castShadow = true;
directionalLight.position.set(-1, 1, 6);
directionalLight.shadow.camera.top = 12;
directionalLight.shadow.camera.right = 12;
directionalLight.shadow.camera.bottom = -12;
directionalLight.shadow.camera.left = -12;
directionalLight.shadow.camera.near = 0.5;
directionalLight.shadow.camera.far = 40;
directionalLight.shadow.mapSize.set(2048, 2048);
directionalLight.shadow.radius = 1;
directionalLight.shadow.normalBias = 0.05;
scene.add(directionalLight);

const ambientLight = new THREE.AmbientLight(0x9fd4ff, 1.15);
scene.add(ambientLight);

// Debug
const lightsGui = renderer.inspector.createParameters("Lights").close();

lightsGui.addColor(directionalLight, "color").name("directionalColor");
lightsGui.add(directionalLight.position, "y", 0, 20, 0.01).name("directionalY");
lightsGui
  .add(directionalLight, "intensity", 0, 10, 0.01)
  .name("directionalIntensity");
lightsGui.addColor(ambientLight, "color").name("ambientColor");
lightsGui.add(ambientLight, "intensity", 0, 5, 0.01).name("ambientIntensity");

/**
 * Slope
 */
const slope = new THREE.Group();
slope.rotation.x = 0.28;
scene.add(slope);

/**
 * Textures
 */
function makeNormal(repeatX, repeatY) {
  const map = new THREE.Texture();
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  return map;
}

const floorNormal = makeNormal(3, 3);
const sphereNormal = makeNormal(2, 2);
const titleNormal = makeNormal(1, 1);

const snowNormalSource = await textureLoader.loadAsync(
  "./snow_field_aerial_nor_gl_2k.jpg",
  // "./snow_03_nor_gl_2k.jpg",
);
for (const map of [floorNormal, sphereNormal, titleNormal]) {
  map.image = snowNormalSource.image;
  map.colorSpace = snowNormalSource.colorSpace;
  map.needsUpdate = true;
}

await createMountainsBackdrop(scene, camera, textureLoader, renderer.inspector);
await createTreesBackdrop(scene, camera, textureLoader, renderer.inspector);

/**
 * Objects
 */
const objectsOptions = {
  wireframe: false,
};

// Sphere
const sphere = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.65, 4),
  new THREE.MeshStandardMaterial({
    wireframe: objectsOptions.wireframe,
    color: 0xf7fbff,
    roughness: 0.88,
    metalness: 0,
    normalMap: sphereNormal,
  }),
);
sphere.castShadow = true;
sphere.receiveShadow = true;
sphere.position.set(0.1, 0.5, 1.25);
sphere.material.normalScale.set(0.55, 0.55);
slope.add(sphere);

const snowmanController = await createSnowman(slope, {
  loadingManager,
  inspector: renderer.inspector,
});

/**
 * Common
 */
const size = 20;
const resolution = 512;
const thickness = uniform(0.5);
const blurStrength = uniform(5);
const accumulationStrength = uniform(0.03);

/**
 * Depth
 */
const halfSize = size * 0.5;
const near = 1;
const safe = uniform(1);
const far = near + safe.value + thickness.value;

//camera
const depthCamera = new THREE.OrthographicCamera(
  -halfSize,
  halfSize,
  halfSize,
  -halfSize,
  near,
  far,
);
depthCamera.position.y = -(near + safe.value);
depthCamera.rotation.x = Math.PI * 0.5;
depthCamera.layers.set(0);
slope.add(depthCamera);
// const cameraHelper = new THREE.CameraHelper(depthCamera);
// scene.add(cameraHelper);
// Render target
const depthRenderTarget = new THREE.RenderTarget(resolution, resolution);

// Depth texture
const depthTexture = new THREE.DepthTexture();
depthRenderTarget.depthTexture = depthTexture;

// Depth material
const depthMaterial = new THREE.NodeMaterial();
depthMaterial.fragmentNode = vec4(0, 0, 0, 1);

/**
 * Compute texture
 */
const snowTexture = new THREE.StorageTexture(resolution, resolution);
snowTexture.format = THREE.RedFormat;
snowTexture.type = THREE.FloatType;

const snowTextureNode = storageTexture(snowTexture).setAccess(
  THREE.NodeAccess.READ_WRITE,
);

// Reset compute
const resetSnowTextureCompute = Fn(() => {
  // sad
  const indexUV = uvec2(
    instanceIndex.mod(resolution), // x
    instanceIndex.div(resolution), // y
  );
  snowTextureNode.store(indexUV, vec4(1, 0, 0, 0));
})().compute(resolution * resolution);
renderer.compute(resetSnowTextureCompute);

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    renderer.compute(resetSnowTextureCompute);
  }
});

// Update compute
const updateSnowTextureCompute = Fn(() => {
  // uv
  const indexUV = uvec2(
    instanceIndex.mod(resolution), // x
    instanceIndex.div(resolution), // y
  );
  const textureUV = indexUV.toVec2().div(resolution);

  //setup
  const clampedDeltaTime = deltaTime.min(1 / 30);
  const currentSnow = snowTextureNode.load(indexUV).r;
  const newSnow = currentSnow.toVar();

  // accumulate
  newSnow.addAssign(accumulationStrength.mul(clampedDeltaTime));

  //Blur
  const side0 = snowTextureNode.load(indexUV.add(ivec2(0, 1))).r;
  const side1 = snowTextureNode.load(indexUV.add(ivec2(1, 0))).r;
  const side2 = snowTextureNode.load(indexUV.add(ivec2(0, -1))).r;
  const side3 = snowTextureNode.load(indexUV.add(ivec2(-1, 0))).r;
  const blurredSnow = add(currentSnow, side0, side1, side2, side3).div(5);

  newSnow.assign(mix(newSnow, blurredSnow, blurStrength.mul(clampedDeltaTime)));

  // Dig depth
  const depth = texture(depthTexture, textureUV).r.remapClamp(
    safe.div(thickness.add(safe)),
    1,
    0,
    thickness,
  );
  newSnow.assign(min(newSnow, depth));

  //Store
  snowTextureNode.store(indexUV, vec4(newSnow, 0, 0, 0));

  //
})().compute(resolution * resolution);

//Debug mesh
const debugMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.NodeMaterial(),
);
debugMesh.material.fragmentNode = vec4(texture(snowTexture).r, 0, 0, 1);
debugMesh.position.y = 2.5;
debugMesh.scale.setScalar(2);
// scene.add(debugMesh);

/**
 * Floor
 */
const geometry = new THREE.PlaneGeometry(size, size, resolution, resolution);

const material = new THREE.MeshStandardNodeMaterial({
  normalMap: floorNormal,
  roughness: 0.5,
  transparent: true,
});
material.opacityNode = uv().sub(0.5).length().smoothstep(0.5, 0.45);

const snowElevation = Fn(([position]) => {
  const snowUV = position.div(size).add(0.5);
  return texture(snowTexture, snowUV).r;
});

material.positionNode = Fn(() => {
  // Elevation
  const newPostion = positionLocal.toVar();
  newPostion.z.addAssign(snowElevation(newPostion.xy));

  // normal
  const spacing = size / resolution;
  const positionA = positionLocal.add(vec3(spacing, 0, 0));
  const positionB = positionLocal.add(vec3(0, spacing, 0));
  positionA.z.addAssign(snowElevation(positionA.xy));
  positionB.z.addAssign(snowElevation(positionB.xy));
  const toA = positionA.sub(newPostion).normalize();
  const toB = positionB.sub(newPostion).normalize();
  normalLocal.assign(cross(toA, toB));

  return newPostion;
})();

const floor = new THREE.Mesh(geometry, material);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
floor.castShadow = true;
slope.add(floor);

/**
 * Title
 */
const font = await fontLoader.loadAsync("./PlayfairDisplay-Bold.typeface.json");
const titleGeometry = new TextGeometry("Snow Time.", {
  font,
  size: 1.88,
  depth: 0.32,
  curveSegments: 14,
  bevelEnabled: true,
  bevelThickness: 0.045,
  bevelSize: 0.03,
  bevelSegments: 3,
});
titleGeometry.computeBoundingBox();
const titleBounds = titleGeometry.boundingBox;
titleGeometry.translate(
  -(titleBounds.max.x + titleBounds.min.x) / 2.2,
  0.5,
  -4,
);
titleGeometry.rotateY(Math.PI / -2.73);
titleGeometry.computeBoundingBox();
titleGeometry.computeVertexNormals();

{
  // Project UVs from the dominant axis so the snow normal map covers letter faces.
  const bounds = titleGeometry.boundingBox;
  const size = bounds
    .getSize(new THREE.Vector3())
    .max(new THREE.Vector3(1e-5, 1e-5, 1e-5));
  const position = titleGeometry.attributes.position;
  const normal = titleGeometry.attributes.normal;
  const uv = new Float32Array(position.count * 2);

  for (let i = 0; i < position.count; i++) {
    const x = (position.getX(i) - bounds.min.x) / size.x;
    const y = (position.getY(i) - bounds.min.y) / size.y;
    const z = (position.getZ(i) - bounds.min.z) / size.z;
    const ax = Math.abs(normal.getX(i));
    const ay = Math.abs(normal.getY(i));
    const az = Math.abs(normal.getZ(i));

    if (az >= ax && az >= ay) {
      uv[i * 2] = x;
      uv[i * 2 + 1] = y;
    } else if (ax >= ay) {
      uv[i * 2] = z;
      uv[i * 2 + 1] = y;
    } else {
      uv[i * 2] = x;
      uv[i * 2 + 1] = z;
    }
  }

  titleGeometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

const title = new THREE.Mesh(titleGeometry);
title.castShadow = true;
title.receiveShadow = true;
title.layers.set(1);
title.position.x = 0;
title.position.y = 0.18;
title.position.z = -3;
slope.add(title);
fitTitle = () => {
  const aspect = sizes.width / Math.max(sizes.height, 1);
  let scale = THREE.MathUtils.clamp(aspect / 1.6, 0.72, 1.12);

  if (sizes.width < 1024) {
    const widthScale = THREE.MathUtils.mapLinear(
      sizes.width,
      360,
      1024,
      0.42,
      0.85,
    );
    scale = Math.min(scale, THREE.MathUtils.clamp(widthScale, 0.42, 0.85));
  }

  title.scale.setScalar(scale);
};
fitTitle();

const titleSnow = createTitleSnow(title, {
  color: 0xadcce6,
  snowColor: 0xffffff,
  roughness: 0.2,
  normalMap: titleNormal,
  normalScale: 1.15,
});

// Debug
const objectsGui = renderer.inspector.createParameters("Objects");
objectsGui.add(objectsOptions, "wireframe").onChange(() => {
  sphere.material.wireframe = objectsOptions.wireframe;
  title.material.wireframe = objectsOptions.wireframe;
  snowmanController.setWireframe(objectsOptions.wireframe);
});

/**
 * Falling snow
 */
const snowfall = createSnowfall(scene, camera);

/**
 * Tweaks
 */

const snowGui = renderer.inspector.createParameters("Snow").close();
snowGui
  .add(thickness, "value", 0, 1, 0.001)
  .name("thickness")
  .onChange(() => {
    const far = near + safe.value + thickness.value;
    depthCamera.far = far;
    depthCamera.updateProjectionMatrix();
  });
snowGui.add(blurStrength, "value", 0, 20, 0.01).name("blurStrength");
snowGui
  .add(accumulationStrength, "value", 0, 1, 0.001)
  .name("accumulationStrength");

// reset button
snowGui
  .addButton(
    {
      reset: () => {
        renderer.compute(resetSnowTextureCompute);
      },
    },
    "reset",
  )
  .name("Reset [space]");

const titleSnowGui = renderer.inspector.createParameters("Title snow");
titleSnowGui.add(titleSnow.params, "speed", 0, 0.2, 0.001).name("speed");
titleSnowGui
  .add(titleSnow.params, "maxThickness", 0, 0.4, 0.005)
  .name("maxThickness");
titleSnowGui
  .addButton(
    {
      reset: () => {
        titleSnow.reset();
      },
    },
    "reset",
  )
  .name("Reset cover");

const snowfallGui = renderer.inspector.createParameters("Snowfall");
snowfallGui.add(snowfall.params, "enabled").name("enabled");
snowfallGui.add(snowfall.params, "speed", 0, 3, 0.01).name("speed");
snowfallGui
  .add(snowfall.params, "fineCount", 100, 5000, 1)
  .name("fineCount")
  .onChange(() => snowfall.rebuild());
snowfallGui
  .add(snowfall.params, "fineSize", 0.02, 0.35, 0.005)
  .name("fineSize")
  .onChange(() => snowfall.applyStyle());
snowfallGui
  .add(snowfall.params, "fineOpacity", 0, 1, 0.01)
  .name("fineOpacity")
  .onChange(() => snowfall.applyStyle());
snowfallGui
  .add(snowfall.params, "bokehCount", 0, 200, 1)
  .name("bokehCount")
  .onChange(() => snowfall.rebuild());
snowfallGui
  .add(snowfall.params, "bokehSize", 0.1, 1.5, 0.01)
  .name("bokehSize")
  .onChange(() => snowfall.applyStyle());
snowfallGui
  .add(snowfall.params, "bokehOpacity", 0, 1, 0.01)
  .name("bokehOpacity")
  .onChange(() => snowfall.applyStyle());

/**
 * Animate
 */
const timer = new THREE.Timer();
const ballLimit = size * 0.42;

const tick = () => {
  timer.update();
  const elapsedTime = timer.getElapsed();
  const step = Math.min(timer.getDelta(), 1 / 30);

  // Update controls
  // controls.update();

  // Cursor + Raycaster
  if (pointerActive) {
    slope.updateWorldMatrix(true, false);
    worldPlane.copy(slopePlane).applyMatrix4(slope.matrixWorld);
    raycaster.setFromCamera(cursor, camera);

    if (raycaster.ray.intersectPlane(worldPlane, intersectPoint)) {
      slope.worldToLocal(intersectPoint);
      intersectPoint.x = THREE.MathUtils.clamp(
        intersectPoint.x,
        -ballLimit,
        ballLimit,
      );
      intersectPoint.z = THREE.MathUtils.clamp(
        intersectPoint.z,
        -ballLimit,
        ballLimit,
      );
      sphere.position.x += (intersectPoint.x - sphere.position.x) * step * 3;
      sphere.position.z += (intersectPoint.z - sphere.position.z) * step * 3;
    }
  }

  sphere.position.y = 0.5;

  snowfall.update(elapsedTime, step);
  titleSnow.update(step);

  // reset
  const rendererState = THREE.RendererUtils.resetRendererState(renderer);
  // Render depth
  floor.visible = false;
  scene.overrideMaterial = depthMaterial;
  renderer.setRenderTarget(depthRenderTarget);
  renderer.render(scene, depthCamera);

  // Restore
  floor.visible = true;
  scene.overrideMaterial = null;
  renderer.setRenderTarget(null);
  THREE.RendererUtils.restoreRendererState(renderer, rendererState);

  // compute snow
  renderer.compute(updateSnowTextureCompute);

  // Render
  renderPipeline.render();
};

renderer.setAnimationLoop(tick);
hideLoader();
