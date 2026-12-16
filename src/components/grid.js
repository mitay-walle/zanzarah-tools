import AFRAME, { THREE } from 'aframe/src';

AFRAME.registerComponent('grid', {
  init() {
    const grid = new THREE.GridHelper(150, 300, 0xBBBBBB, 0x888888);
    grid.material.transparent = true;
    grid.material.opacity = 0.16;
    grid.material.depthWrite = false;
    grid.userData.editorOverlay = true;
    grid.userData.editorGrid = true;
    this.el.setObject3D('grid', grid);
  },
});
