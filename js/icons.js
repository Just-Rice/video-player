// The one icon set: 24px grid, 2px round line.
const PATHS = {
  play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
  pause: '<path d="M6 4.5h4v15H6zm8 0h4v15h-4z" fill="currentColor"/>',
  back: '<path d="M12 5a8 8 0 1 1-7.6 5.5M12 5l3.5-3M12 5l3.5 3"/>',
  fwd: '<g transform="matrix(-1 0 0 1 24 0)"><path d="M12 5a8 8 0 1 1-7.6 5.5M12 5l3.5-3M12 5l3.5 3"/></g>',
  next: '<path d="M5 5v14l9.5-7z" fill="currentColor"/><path d="M18 5v14"/>',
  vol: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  muted: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  pip: '<path d="M3.5 5.5h17v13h-17z"/><path d="M12 11.5h6v4.5h-6z" fill="currentColor"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  shrink: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
  left: '<path d="m14.5 5-7 7 7 7"/>',
  right: '<path d="m9.5 5 7 7-7 7"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  link: '<path d="M9 15l6-6M10.5 7l2-2a4.2 4.2 0 0 1 6 6l-2 2M13.5 17l-2 2a4.2 4.2 0 0 1-6-6l2-2"/>',
};
export const icon = (name, size = 22) => `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;

// Fills <i data-icon="play"></i> placeholders in the page.
export function paintIcons(root = document) {
  root.querySelectorAll('i[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon, Number(el.dataset.size) || 22); });
}
