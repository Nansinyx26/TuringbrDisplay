import React, { useEffect, useRef } from 'react';
import { videoManager } from '../themes/videoManager';

export const VideoBackground = ({ videoSettings, accessibility }) => {
  const videoRef = useRef(null);

  const isGif = videoSettings.isGif || videoSettings.type === 'gif' || videoSettings.url?.endsWith('.gif');

  // Apply CSS root variables whenever videoSettings change
  useEffect(() => {
    videoManager.applyVideoStyles(videoSettings);
  }, [videoSettings]);

  // Handle video element playback properties
  useEffect(() => {
    if (isGif || !videoRef.current) return;

    if (accessibility?.reducedMotion) {
      videoRef.current.pause();
    } else {
      videoManager.updateVideoElement(videoRef, videoSettings);
    }
  }, [videoSettings, accessibility?.reducedMotion, isGif]);

  // Tab Visibility Auto-Pause
  useEffect(() => {
    if (isGif) return;
    const cleanup = videoManager.setupVisibilityListener((isHidden) => {
      if (!videoRef.current) return;
      if (isHidden) {
        videoRef.current.pause();
      } else if (!videoSettings.paused && !accessibility?.reducedMotion) {
        videoRef.current.play().catch(console.warn);
      }
    });
    return cleanup;
  }, [videoSettings.paused, accessibility?.reducedMotion, isGif]);

  return (
    <div id="video-background">
      {isGif ? (
        <img
          src={videoSettings.url}
          alt={videoSettings.title || 'Background GIF'}
          className={accessibility?.lowHardwareMode ? 'low-res-gpu' : 'high-gpu'}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'var(--video-fit, cover)',
            filter: 'opacity(var(--video-opacity, 1)) blur(var(--video-blur, 0px)) brightness(var(--video-brightness, 1)) saturate(var(--video-saturate, 1))'
          }}
        />
      ) : (
        <video
          ref={videoRef}
          key={videoSettings.url}
          autoPlay={!videoSettings.paused && !accessibility?.reducedMotion}
          muted={videoSettings.muted}
          loop={videoSettings.loop}
          playsInline
          preload="auto"
          className={accessibility?.lowHardwareMode ? 'low-res-gpu' : 'high-gpu'}
        >
          <source src={videoSettings.url} type={videoSettings.type === 'webm' ? 'video/webm' : 'video/mp4'} />
          Seu navegador não suporta este tipo de vídeo.
        </video>
      )}
      <div className="overlay"></div>
    </div>
  );
};
