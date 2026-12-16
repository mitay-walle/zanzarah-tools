import AFRAME from 'aframe/src';

import { readFile } from 'utils/files';

AFRAME.registerComponent('fs-browser', {
  schema: {
    openOnDrop: { default: true },
  },

  init() {
    const { el: { components: { fs } } } = this;

    this.dropped = new Map();
    this.roots = [];
    this.resources = new Map();
    this.mod = new Map();
    const component = this;

    this.cleanup = fs.registerFileSystem({
      id: 'browser',
      entity: component,
      async load(options, onLoad, onProgress, onError) {
        const { url, responseType = 'text' } = options;
        const entry = await component.findFile(url);
        if (entry) {
          try {
            const file = await new Promise((resolve, reject) => {
              entry.file(resolve, reject);
            });
            onLoad(await readFile(file, responseType));
          } catch (err) {
            if (onError) {
              onError(err);
            }
          }
          return;
        }
        if (onError) {
          onError(new Error(`File not found: ${url}`));
        }
      },
      async index() {
        const dropped = new Map();
        for (const root of component.roots) {
          await component.listAllFiles(root, dropped);
        }
        component.dropped = dropped;
        return Array.from(new Map([...component.resources, ...component.mod, ...dropped]).values(), item => item.path);
      },
      async includes({ url }) {
        return Boolean(await component.findFile(url));
      },
    });
  },

  async listAllFiles(directory, result, prefix = directory.fullPath.length + 1) {
    const reader = directory.createReader();
    while (true) {
      const entries = await new Promise((resolve, reject) => {
        reader.readEntries(resolve, reject);
      });
      if (entries.length === 0) {
        return;
      }
      for (const entry of entries) {
        if (entry.isFile) {
          const path = entry.fullPath.slice(prefix);
          result.set(path.toLowerCase(), { path, entry });
        }
        if (entry.isDirectory) {
          await this.listAllFiles(entry, result, prefix);
        }
      }
    }
  },
  async findFile(url) {
    const key = url.toLowerCase();
    const mapped = key.replace(/^pack\//, 'resources/');
    const dropped = this.dropped.get(key) || this.dropped.get(mapped);
    if (dropped) {
      return dropped.entry;
    }
    const resource = this.mod.get(key) || this.mod.get(mapped) || this.resources.get(key) || this.resources.get(mapped);
    if (resource) {
      if (resource.load) {
        return { file: (resolve, reject) => resource.load().then(resolve, reject) };
      }
      return { file: resolve => resolve(resource.file) };
    }
    for (const directory of this.roots) {
      try {
        return await new Promise((resolve, reject) => {
          directory.getFile(url, {}, resolve, reject);
        });
      } catch (err) {
        continue;
      }
    }
    return null;
  },

  mountLocal(assets, fetchBlob) {
    this.resources = new Map();
    for (const asset of assets) {
      this.resources.set(asset.path.toLowerCase(), {
        path: asset.path,
        source: asset.source,
        pack: asset.pack,
        replaces: asset.replaces,
        effect: asset.effect,
        size: asset.size,
        lastModified: asset.lastModified,
        load: () => fetchBlob(asset.id),
      });
    }
    this.el.emit('fs-updated', { id: 'browser' });
  },
  replacedSource(path, source) {
    const base = this.resources.get(path.toLowerCase());
    if (!base) {
      return undefined;
    }
    if (base.source === source) {
      return base.replaces;
    }
    return { pack: base.pack, source: base.source };
  },
  metadata(path) {
    const key = path.toLowerCase();
    if (this.dropped.has(key) && this.roots.length > 0) {
      const source = this.roots[0].name;
      return { source, replaces: this.replacedSource(path, source) };
    }
    const item = this.mod.get(key) || this.resources.get(key);
    if (item && item.file) {
      const source = this.mod.has(key) ? item.file.webkitRelativePath.split('/')[0] : '';
      return {
        source,
        replaces: source ? this.replacedSource(path, source) : undefined,
        file: item.file,
        size: item.file.size,
        lastModified: item.file.lastModified,
      };
    }
    if (!item && this.roots.length > 0) {
      return { source: this.roots[0].name };
    }
    return item;
  },
  clearMod() {
    this.mod.clear();
    this.dropped = new Map();
    this.roots = [];
    this.el.emit('fs-updated', { id: 'browser' });
  },
  mountResources(files, mod = false, packed = []) {
    const next = new Map(packed.map(item => [item.path.toLowerCase(), item]));
    for (const file of files) {
      const path = file.webkitRelativePath.replace(/^(?:[^/]+\/)?resources\//i, 'Resources/');
      const relative = mod ? file.webkitRelativePath.split('/').slice(1).join('/') : path.replace(/^[^/]+\/data\//i, 'Data/');
      if ((mod || path.startsWith('Resources/') || /^Data\//i.test(relative)) && !/\.pak$/i.test(relative)) {
        next.set(relative.toLowerCase(), { path: relative, file });
      }
    }
    if (next.size === 0) {
      return 0;
    }
    if (mod) {
      this.mod = next;
    } else {
      this.resources = next;
    }
    this.el.emit('fs-updated', { id: 'browser' });
    return next.size;
  },
  addRoot(root) {
    this.roots.push(root);
    this.el.emit('fs-updated', {
      id: 'browser',
    });
  },
  reset() {
    this.dropped = new Map();
    this.roots = [];
    this.resources = new Map();
    this.mod = new Map();
    this.el.emit('fs-updated', {
      id: 'browser',
    });
  },

  remove() {
    this.cleanup();
  },
});
