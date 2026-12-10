// Runs in the test browser. A timeout and a MediaError are separate observations.
export async function observeMedia({ path, duration, deadline }) {
  const video = document.createElement('video');
  video.preload = 'auto';
  video.playsInline = true;
  video.muted = true;
  document.body.append(video);
  let stage = 'loadeddata';
  function waitForEvent(name) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish('TIMEOUT'), deadline);
      const ready = () => finish();
      const error = () => finish('FAIL', video.error?.code);
      function finish(status, code) {
        clearTimeout(timer);
        video.removeEventListener(name, ready);
        video.removeEventListener('error', error);
        if (status) reject({ status, mediaErrorCode: code }); else resolve();
      }
      video.addEventListener(name, ready, { once: true });
      video.addEventListener('error', error, { once: true });
    });
  }
  try {
    const ready = waitForEvent(stage);
    video.src = path;
    await ready;
    const dimensions = { width: video.videoWidth, height: video.videoHeight };
    const decodedDuration = video.duration;
    const ctx = Object.assign(document.createElement('canvas'), { width: 160, height: 100 }).getContext('2d');
    function pixels() {
      ctx.drawImage(video, 0, 0, 160, 100);
      return ctx.getImageData(0, 0, 160, 100).data;
    }
    const opening = pixels();
    stage = 'seeked';
    const sought = waitForEvent(stage);
    video.currentTime = Math.min(duration, decodedDuration) * .66;
    await sought;
    const middle = pixels();
    stage = 'play';
    let timer;
    try {
      await Promise.race([video.play(), new Promise((_, reject) => {
        timer = setTimeout(() => reject({ status: 'TIMEOUT' }), deadline);
      })]);
    } finally {
      clearTimeout(timer);
    }
    const start = video.currentTime;
    // Stay away from the end even for short comparison fixtures.
    const available = decodedDuration - start;
    const minimum = Math.min(.1, available / 4);
    const end = performance.now() + deadline;
    while (performance.now() < end && video.currentTime - start <= minimum) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    return { status: 'PASS', ...dimensions, duration: decodedDuration,
      pixelsChanged: opening.some((value, index) => value !== middle[index]),
      advanced: minimum > 0 && video.currentTime - start > minimum };
  } catch (error) {
    return { status: error.status ?? 'FAIL', stage, readyState: video.readyState,
      mediaErrorCode: error.mediaErrorCode, reason: error.message };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
  }
}

export function classifyPlayback(observation, spec) {
  if (observation.status !== 'PASS') return { ...observation, check: 'decode/playback' };
  const checks = {
    dimensions: observation.width === spec.width && observation.height === spec.height,
    duration: Number.isFinite(observation.duration) && Math.abs(observation.duration - spec.duration) <= spec.tolerance,
    seekPixels: observation.pixelsChanged,
    playbackClock: observation.advanced,
  };
  return { ...observation, checks, status: Object.values(checks).every(value => value === true) ? 'PASS' : 'FAIL' };
}
