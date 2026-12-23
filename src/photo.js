// Photo key: saves the current frame (world only, no HUD) as a PNG download.

const pad = (n) => String(n).padStart(2, '0');

/** yoyo-world-20261223-235901.png, in the player's local time */
export function photoFileName(date = new Date()) {
  const d = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const t = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `yoyo-world-${d}-${t}.png`;
}

/**
 * Must run right after the frame is rendered: the WebGL canvas keeps no copy of older frames.
 * Calls onDone(name) once the file is handed to the browser, or onDone(null) if it failed.
 */
export function capturePhoto(canvas, onDone = () => {}) {
  const name = photoFileName();
  canvas.toBlob((blob) => {
    if (!blob) return onDone(null);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onDone(name);
  }, 'image/png');
}
