import { createImageBackdrop } from "./backdrop.js";

/** Trees layer — closer than mountains. */
export function createTreesBackdrop(scene, camera, textureLoader, inspector) {
  return createImageBackdrop(scene, camera, textureLoader, inspector, {
    url: "./trees_min.webp",
    name: "Trees",
    renderOrder: -1,
    params: {
      blur: 1,
      opacity: 1,
      width: 52,
      height: 29,
      x: 30,
      y: 7,
      z: -17,
    },
  });
}

/** Mountains layer — behind the trees. */
export function createMountainsBackdrop(
  scene,
  camera,
  textureLoader,
  inspector,
) {
  return createImageBackdrop(scene, camera, textureLoader, inspector, {
    url: "./row-of-snow-covered-mountains_min.webp",
    name: "Mountains",
    renderOrder: -2,
    params: {
      blur: 0,
      opacity: 1,
      width: 53,
      height: 36,
      x: 36,
      y: 10.5,
      z: -40,
    },
  });
}
