import * as THREE from 'three'

const cube = new THREE.BoxGeometry()
export const gold = 0xffd185
export const mint = 0x7dfff1

export function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number, lit = true) {
  const material = lit ? new THREE.MeshStandardMaterial({ color, flatShading: true }) : new THREE.MeshBasicMaterial({ color })
  const object = new THREE.Mesh(geometry, material)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}

export function block(parent: THREE.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number, lit = true) {
  const object = mesh(parent, cube, color, x, y, z, lit)
  object.scale.set(w, h, d)
  return object
}

export function ring(parent: THREE.Object3D, radius: number, width: number, color: number, y: number) {
  const circle = mesh(parent, new THREE.RingGeometry(radius - width, radius, 80), color, 0, y, 0, false)
  circle.rotation.x = -Math.PI / 2
  return circle
}
