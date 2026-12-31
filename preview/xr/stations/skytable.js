// Sky Table: mixed reality on Meta Quest 3/3S. In a passthrough session the current flight world shrinks to a
// glowing 1.2 m tile floating at table height in your room, centred on your aircraft, which flies over it
// (drawn larger so you can follow it). Online pilots, tour arrows and clouds come along. Your room stays visible.
import * as THREE from 'three';

const SCALE = 1 / 21000, HALF = 0.6, CLIP = HALF + 0.025;

export class SkyTable {
  constructor(st) { this.st = st; this.active = false; }

  enter(lab) {
    const st = this.st;
    this.active = true;
    this.saved = { parent: st.root.parent, planeScale: st.plane.scale.clone(), shadow: lab.sun.castShadow, follow: lab.shadowFollow, near: lab.camera.near };
    // the table: a group in the room, about arm's length ahead at sitting desk height
    this.table = new THREE.Group(); this.table.position.set(0, 0.78, -0.85); lab.scene.add(this.table);
    this.world = new THREE.Group(); this.world.scale.setScalar(SCALE); this.table.add(this.world);
    this.world.add(st.root);
    // a slim base with a gold rim under the map
    const base = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.04, 0.02, HALF * 2 + 0.04), new THREE.MeshStandardMaterial({ color: 0x0d1720, roughness: 0.5, metalness: 0.4, transparent: true, opacity: 0.85 }));
    base.position.y = -0.03; this.table.add(base);
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(HALF * 2 + 0.04, 0.02, HALF * 2 + 0.04)), new THREE.LineBasicMaterial({ color: 0xc5a36a }));
    rim.position.y = -0.03; this.table.add(rim);
    // show only the tile: four clipping planes around the table (world space)
    const p = this.table.position;
    lab.renderer.clippingPlanes = [
      new THREE.Plane(new THREE.Vector3(1, 0, 0), -(p.x - CLIP)), new THREE.Plane(new THREE.Vector3(-1, 0, 0), p.x + CLIP),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), -(p.z - CLIP)), new THREE.Plane(new THREE.Vector3(0, 0, -1), p.z + CLIP),
    ];
    // the aircraft is drawn 70× larger so it reads at this scale; shadows and the painted sky are off
    st.plane.scale.multiplyScalar(70);
    lab.sun.castShadow = false;
    if (st.paintedSky) st.paintedSky.visible = false;
    if (st.cirrus) st.cirrus.visible = false;
    lab.camera.near = 0.02; lab.camera.updateProjectionMatrix();
    lab.ui.toast('Sky Table: your world is on the table in front of you. Fly with the sticks as usual.', 'good');
  }

  exit(lab) {
    if (!this.active) return;
    const st = this.st;
    this.active = false;
    this.saved.parent.add(st.root);
    st.root.position.set(0, 0, 0);
    st.plane.scale.copy(this.saved.planeScale);
    lab.sun.castShadow = this.saved.shadow; lab.shadowFollow = this.saved.follow;
    lab.renderer.clippingPlanes = [];
    if (st.paintedSky) st.paintedSky.visible = true;
    lab.camera.near = this.saved.near; lab.camera.updateProjectionMatrix();
    this.table.removeFromParent(); this.table = null;
  }

  /** Keep the aircraft over the middle of the tile: slide the world under it. */
  update() {
    if (!this.active) return;
    const s = this.st.state, ground = Math.max(0, this.st.height(s.x, s.z));
    this.st.root.position.set(-s.x, -ground * 0.6, -s.z);
    this.st.lab.rig.position.set(0, 0, 0); this.st.lab.rig.quaternion.identity();
  }
}
