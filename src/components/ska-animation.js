import AFRAME, { THREE } from 'aframe/src';

import { getRootPath } from 'utils/paths';

AFRAME.registerComponent('ska-animation', {
  multiple: true,
  schema: { type: 'asset' },

  init() {
    this.model = null;
    this.skaLoader = new THREE.SKALoader();
    this.skaLoader.setPath(getRootPath());
  },

  update() {
    if (!this.data) {
      return;
    }
    this.remove();
    this.load(this.data);
  },

  remove() {
    // Clip cleanup is still pending.
  },

  load(skaUrl) {
    this.skaLoader.setName(this.id);
    this.skaLoader.load(skaUrl, clip => {
      // The mixer currently listens for animation-loaded.
      this.el.emit('animation-loaded', { clip });
    });
  },
});
