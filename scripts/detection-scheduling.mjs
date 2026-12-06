/** Let native perception/render flags paint before background sensory work. */
export function afterVisionFrame() {
  if (typeof globalThis.requestAnimationFrame !== 'function') return Promise.resolve();
  return new Promise(resolve => {
    let frame, timer;
    const finish = () => {clearTimeout(timer); if (frame != null) globalThis.cancelAnimationFrame?.(frame); resolve();};
    // Background tabs may suspend RAF. Do not stall the detection queue there.
    timer = setTimeout(finish, 50);
    frame = requestAnimationFrame(() => {frame = null; setTimeout(finish, 0);});
  });
}
