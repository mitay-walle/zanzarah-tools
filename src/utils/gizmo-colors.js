// Unity Foundations iconography palette, dark and light variants.
const graphics = [0x80D8FF, 0x0C6CCB];
const palette = {
  neutral: [0xC4C4C4, 0x555555],
  origin: [0x57AEFF, 0x0F49BD],
  world: [0xFF6E40, 0xB73C15],
  sound: [0x60CECA, 0x167A77],
  effect: [0xE195FF, 0xA134B2],
  light: [0xFFC107, 0xC99700],
  trigger: [0xB2FF59, 0x2E7D32],
  dff: graphics,
  obj: graphics,
  aed: graphics,
  dynamic_model: graphics,
  model_v3: graphics,
  fo_model_v4: graphics,
  x: [0xFD8678, 0xB25553],
  y: [0x69E39F, 0x00876A],
  z: [0x57AEFF, 0x0F49BD],
  selected: [0xFFBA6B, 0xB76106],
};

export function gizmoColor(kind) {
  const light = document.documentElement.dataset.theme === 'light';
  return (palette[kind] || palette.neutral)[light ? 1 : 0];
}
