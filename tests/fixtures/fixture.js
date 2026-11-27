// Shared fixture helpers. Attaches the self-made sample video to <video data-src>,
// falling back to a canvas stream if the file is missing.
(function () {
  function canvasStream(label) {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    const start = performance.now();
    (function draw() {
      const t = (performance.now() - start) / 1000;
      ctx.fillStyle = `hsl(${(t * 50) % 360} 55% 25%)`;
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = '#fff';
      ctx.font = '600 40px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(label + ' ' + t.toFixed(1) + 's', 320, 190);
      requestAnimationFrame(draw);
    })();
    return canvas.captureStream(30);
  }

  function attach(video) {
    const label = video.dataset.label || 'video';
    video.addEventListener(
      'error',
      () => {
        video.removeAttribute('src');
        video.srcObject = canvasStream(label);
        if (video.autoplay) video.play().catch(() => {});
      },
      { once: true },
    );
    video.src = video.dataset.src || 'media/sample.webm';
  }

  window.fvFixture = {
    attach,
    attachAll(root) {
      (root || document).querySelectorAll('video[data-src], video[data-fixture]').forEach(attach);
    },
    makeVideo(opts) {
      const v = document.createElement('video');
      v.dataset.fixture = '';
      v.dataset.label = (opts && opts.label) || 'dynamic';
      v.controls = true;
      v.muted = !!(opts && opts.muted);
      v.loop = true;
      v.playsInline = true;
      if (opts && opts.width) v.style.width = opts.width + 'px';
      attach(v);
      return v;
    },
  };
  document.addEventListener('DOMContentLoaded', () => window.fvFixture.attachAll());
})();
