// Video Manager utility handling video style parameters, DOM element updates, and performance listeners

export const videoManager = {
  // Apply CSS filter and opacity variables to the document root
  applyVideoStyles: (settings) => {
    if (!settings) return;
    const root = document.documentElement;
    root.style.setProperty('--video-opacity', settings.opacity ?? 1);
    root.style.setProperty('--video-blur', `${settings.blur ?? 0}px`);
    root.style.setProperty('--video-brightness', settings.brightness ?? 1);
    root.style.setProperty('--video-saturate', settings.saturation ?? 1);
    root.style.setProperty('--video-fit', settings.fit || 'cover');
  },

  // Directly update video element playback, speed, loop, and mute
  updateVideoElement: (videoRef, settings) => {
    if (!videoRef || !videoRef.current) return;
    const video = videoRef.current;

    video.playbackRate = settings.speed || 1;
    video.muted = settings.muted ?? true;
    video.loop = settings.loop ?? true;

    if (settings.paused) {
      video.pause();
    } else {
      video.play().catch(e => console.warn('Autoplay prevented or interrupted:', e));
    }
  },

  // Setup performance listener: Auto pause when browser tab becomes inactive
  setupVisibilityListener: (onVisibilityChange) => {
    const handleVisibilityChange = () => {
      const isHidden = document.hidden;
      onVisibilityChange(isHidden);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  },

  // Hardware Concurrency / Performance Diagnostic
  detectLowPowerDevice: () => {
    const cores = navigator.hardwareConcurrency || 4;
    // Devices with <= 2 logical cores or low memory are considered lower hardware spec
    const lowMemory = navigator.deviceMemory && navigator.deviceMemory < 4;
    return cores <= 2 || lowMemory;
  }
};
