import * as THREE from "three/webgpu";

function createBlurredTexture(source, blurPx) {
  const image = source.image;
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (blurPx > 0) {
    context.filter = `blur(${blurPx}px)`;
  }
  context.drawImage(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Image plane in front of SkyMesh so sky shows through alpha.
 * Use a farther z / lower renderOrder for layers behind others.
 */
export async function createImageBackdrop(
  scene,
  camera,
  textureLoader,
  inspector,
  {
    url,
    name = "Backdrop",
    renderOrder = -1,
    params: paramOverrides = {},
  } = {},
) {
  const source = await textureLoader.loadAsync(url);
  source.colorSpace = THREE.SRGBColorSpace;

  const params = {
    blur: 1,
    opacity: 1,
    width: 52,
    height: 29,
    x: 0,
    y: 7,
    z: -20,
    ...paramOverrides,
  };

  let map = createBlurredTexture(source, params.blur);
  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: params.opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.name = name;
  mesh.scale.set(params.width, params.height, 1);
  mesh.position.set(params.x, params.y, params.z);
  mesh.lookAt(camera.position);
  mesh.layers.set(1);
  mesh.renderOrder = renderOrder;
  scene.add(mesh);

  function applyTransform() {
    mesh.scale.set(params.width, params.height, 1);
    mesh.position.set(params.x, params.y, params.z);
    mesh.lookAt(camera.position);
  }

  function applyBlur(value) {
    map.dispose();
    map = createBlurredTexture(source, value);
    material.map = map;
    material.needsUpdate = true;
  }

  if (inspector) {
    const gui = inspector.createParameters(name);
    gui.add(params, "blur", 0, 16, 0.5).name("blur").onChange(applyBlur);
    gui.add(params, "opacity", 0, 1, 0.01).onChange((value) => {
      material.opacity = value;
    });
    gui.add(params, "width", 10, 120, 0.5).onChange(applyTransform);
    gui.add(params, "height", 6, 80, 0.5).onChange(applyTransform);
    gui.add(params, "x", -60, 60, 0.1).onChange(applyTransform);
    gui.add(params, "y", -20, 40, 0.1).onChange(applyTransform);
    gui.add(params, "z", -120, -5, 0.1).onChange(applyTransform);
  }

  return {
    params,
    mesh,
    applyTransform,
    applyBlur,
  };
}
