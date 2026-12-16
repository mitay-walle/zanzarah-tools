import AFRAME, { THREE } from 'aframe/src';

import { gizmoColor } from 'utils/gizmo-colors';

const MarkerSizes = {
  world: 2,
  light: 0.5,
};

AFRAME.registerComponent('z-entity', {
  schema: {
    type: { type: 'string' },
    singleton: { default: false },
  },

  init() {
    this.createMarker();
    this.createArrow();
    this.refreshOpacity = this.refreshOpacity.bind(this);
    this.el.addEventListener('stateadded', this.refreshOpacity);
    this.el.addEventListener('stateremoved', this.refreshOpacity);
    this.refreshOpacity();
  },
  remove() {
    this.el.removeEventListener('stateadded', this.refreshOpacity);
    this.el.removeEventListener('stateremoved', this.refreshOpacity);
    this.el.removeObject3D('arrow');
    this.el.removeObject3D('marker');
  },

  createMarker() {
    const { type } = this.data;
    this.marker = this.el.getOrCreateObject3D('marker', THREE.Mesh);
    this.marker.material.color = new THREE.Color(gizmoColor(type));
    this.marker.userData.editorOverlay = true;
    this.marker.material.wireframe = true;
    this.marker.geometry = new THREE.SphereBufferGeometry(
      MarkerSizes[type] || 1, 4, 2
    );
  },
  createArrow() {
    const { type } = this.data;
    this.arrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, 0),
      (MarkerSizes[type] || 1) * 2,
      this.getMarkerColor()
    );
    this.arrow.cone.material.wireframe = true;
    this.arrow.userData.editorOverlay = true;
    this.el.setObject3D('arrow', this.arrow);
  },

  refreshOpacity() {
    const opacity = this.el.is('selected') ? 0.8 : 0.25;
    const mesh = this.el.getObject3D('mesh');
    for (const helper of [this.marker, this.arrow, mesh]) {
      if (helper && helper.userData.editorOverlay) {
        helper.userData.editorGizmo = true;
        helper.traverse(({ material }) => {
          if (material) {
            material.transparent = true;
            material.depthWrite = false;
            material.opacity = opacity;
          }
        });
      }
    }
  },
  refreshColor() {
    const { type } = this.data;
    const color = this.marker.material.color.setHex(gizmoColor(type));
    this.arrow.setColor(color);
    const mesh = this.el.getObject3D('mesh');
    if (mesh && type === 'trigger') {
      mesh.material.color.copy(color);
    }
    if (mesh && type === 'light') {
      mesh.setColor(color);
    }
  },
  getMarkerColor() {
    return this.marker.material.color;
  },
  setMarkerScale(value) {
    this.marker.scale.set(value, value, value);
  },
  toggleMarker(visible) {
    this.marker.visible = visible;
    this.arrow.visible = visible;
  },
});
