import * as THREE from "three/webgpu";
import { attribute, color, mix, positionLocal, uniform } from "three/tsl";
import { Fn } from "three/tsl";

const weldScale = 1e5;
const weldNormal = new THREE.Vector3();

function bakeSnowNormals(geometry) {
  if (!geometry.attributes.normal) geometry.computeVertexNormals();

  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const count = position.count;
  const groups = new Map();

  for (let i = 0; i < count; i++) {
    const key = `${Math.round(position.getX(i) * weldScale)}|${Math.round(position.getY(i) * weldScale)}|${Math.round(position.getZ(i) * weldScale)}`;
    const group = groups.get(key);
    if (group) group.push(i);
    else groups.set(key, [i]);
  }

  const snowNormal = new Float32Array(count * 3);

  for (const group of groups.values()) {
    weldNormal.set(0, 0, 0);
    for (const index of group) {
      weldNormal.x += normal.getX(index);
      weldNormal.y += normal.getY(index);
      weldNormal.z += normal.getZ(index);
    }
    if (weldNormal.lengthSq() < 1e-8) {
      weldNormal.set(
        normal.getX(group[0]),
        normal.getY(group[0]),
        normal.getZ(group[0]),
      );
    } else {
      weldNormal.normalize();
    }
    for (const index of group) {
      const offset = index * 3;
      snowNormal[offset] = weldNormal.x;
      snowNormal[offset + 1] = weldNormal.y;
      snowNormal[offset + 2] = weldNormal.z;
    }
  }

  geometry.setAttribute("snowNormal", new THREE.BufferAttribute(snowNormal, 3));
}

/**
 * Grows a thin snow cap on upward-facing faces of a mesh.
 * "Up" is world up, expressed in the mesh's local space.
 *
 * TextGeometry is a triangle soup: the cap, bevel, and walls duplicate
 * the same corner instead of sharing it. Displacing each copy along its
 * own face normal opens a crack. Coincident corners get one averaged
 * normal so the shell stays closed.
 */
export function createTitleSnow(mesh, materialOptions = {}) {
  const cover = uniform(0);
  const upLocal = uniform(new THREE.Vector3(0, 1, 0));
  const params = {
    speed: 0.01,
    maxThickness: 0.12,
  };
  const maxCover = uniform(params.maxThickness);

  const letterColor = color(materialOptions.color ?? 0xadcce6);
  const snowLayerColor = color(materialOptions.snowColor ?? 0xffffff);

  const material = new THREE.MeshStandardNodeMaterial({
    color: materialOptions.color ?? 0xadcce6,
    roughness: materialOptions.roughness ?? 0.84,
    metalness: 0,
    normalMap: materialOptions.normalMap,
  });
  const normalScale = materialOptions.normalScale ?? 1.15;
  material.normalScale.set(normalScale, normalScale);

  bakeSnowNormals(mesh.geometry);

  const snowNormal = attribute("snowNormal", "vec3");
  const snowMask = Fn(() => snowNormal.dot(upLocal).smoothstep(0.35, 0.85));

  material.positionNode = Fn(() => {
    const position = positionLocal.toVar();
    const noise = positionLocal.x
      .mul(9.1)
      .add(positionLocal.z.mul(6.3))
      .sin()
      .mul(0.15)
      .add(0.85);
    const thickness = cover.mul(snowMask()).mul(noise);
    position.addAssign(snowNormal.mul(thickness));
    return position;
  })();

  material.colorNode = Fn(() => {
    const grown = cover.smoothstep(maxCover.mul(0.08), maxCover.mul(0.45));
    return mix(letterColor, snowLayerColor, snowMask().mul(grown));
  })();

  mesh.material = material;

  const worldUp = new THREE.Vector3(0, 1, 0);
  const inverse = new THREE.Matrix4();
  const localUp = new THREE.Vector3();

  function updateUp() {
    mesh.updateWorldMatrix(true, false);
    inverse.copy(mesh.matrixWorld).invert();
    localUp.copy(worldUp).transformDirection(inverse);
    upLocal.value.copy(localUp);
  }

  function update(delta) {
    updateUp();
    maxCover.value = Math.max(params.maxThickness, 1e-4);
    const grown = cover.value + params.speed * delta;
    cover.value = Math.min(Math.max(grown, 0), params.maxThickness);
  }

  function reset() {
    cover.value = 0;
  }

  updateUp();

  return {
    params,
    material,
    update,
    reset,
    updateUp,
  };
}
