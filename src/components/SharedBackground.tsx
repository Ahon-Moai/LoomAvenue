import React, { useState, useEffect, useRef } from 'react';

export default function SharedBackground() {
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    // 1. Instant preload of the poster image
    const img = new Image();
    img.src = "https://ik.imagekit.io/t1q0n1ovm/image.png";
    img.onload = () => setImageLoaded(true);

    // 2. Fallback timer so UI doesn't hang if browser throttles video background
    const preloadFallback = setTimeout(() => {
      setVideoLoaded(true);
    }, 3500);

    // 3. High-performance Visibility Management: pause video when tab is hidden to save GPU & battery
    const handleVisibility = () => {
      if (!videoRef.current) return;
      if (document.hidden) {
        videoRef.current.pause();
      } else {
        const playPromise = videoRef.current.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            // Silently handle autoplay prevention
          });
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // 4. Mobile autoplay unlocker: ensure video plays on first user interaction if locked by low-power mode
    const unlockAutoplay = () => {
      if (videoRef.current && videoRef.current.paused) {
        videoRef.current.play().then(() => {
          setVideoLoaded(true);
        }).catch(() => {});
      }
      window.removeEventListener('touchstart', unlockAutoplay);
      window.removeEventListener('click', unlockAutoplay);
    };
    window.addEventListener('touchstart', unlockAutoplay, { passive: true, once: true });
    window.addEventListener('click', unlockAutoplay, { passive: true, once: true });

    return () => {
      clearTimeout(preloadFallback);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('touchstart', unlockAutoplay);
      window.removeEventListener('click', unlockAutoplay);
    };
  }, []);

  return (
    <div className="fixed inset-0 w-full h-full z-0 overflow-hidden pointer-events-none bg-[#1e1a15]">
      {/* 1. Low-res Instant Placeholder Background (zero black flash) */}
      <div 
        className="absolute inset-0 bg-[#1e1a15] bg-cover bg-center filter brightness-[0.55] contrast-[1.05] grayscale-[20%] transition-opacity duration-1000 z-0"
        style={{
          backgroundImage: `url('https://ik.imagekit.io/t1q0n1ovm/image.png')`,
          opacity: videoLoaded ? 0 : 1,
        }}
      />

      {/* 2. Full Screen Background Image */}
      <div 
        className="absolute inset-0 bg-cover bg-center filter brightness-[0.55] contrast-[1.05] grayscale-[20%] transition-all duration-[1200ms] ease-out z-0"
        style={{
          backgroundImage: `url('https://ik.imagekit.io/t1q0n1ovm/image.png')`,
          opacity: (!videoLoaded && imageLoaded) ? 1 : 0,
          transform: imageLoaded ? 'scale(1)' : 'scale(1.03)',
        }}
      />

      {/* 3. Ultra-Optimized Background Video */}
      <video
        ref={videoRef}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        poster="https://ik.imagekit.io/t1q0n1ovm/image.png"
        controls={false}
        disablePictureInPicture
        disableRemotePlayback
        onCanPlay={() => setVideoLoaded(true)}
        onCanPlayThrough={() => setVideoLoaded(true)}
        onLoadedData={() => setVideoLoaded(true)}
        onLoadedMetadata={() => setVideoLoaded(true)}
        onPlay={() => setVideoLoaded(true)}
        onPlaying={() => setVideoLoaded(true)}
        className={`absolute inset-0 w-full h-full object-cover transform-gpu transition-opacity duration-700 filter brightness-[0.6] contrast-[1.05] grayscale-[20%] z-0 ${
          videoLoaded ? 'opacity-80 scale-100' : 'opacity-0 scale-102'
        }`}
      >
        {/* User requested primary video source */}
        <source src="https://files.feliciteclo.com/videos/the-hidden-ivy-cafe-moewalls-com.mp4" type="video/mp4" />
        {/* Seamless CDN mirror fallback in case of CORS/network availability */}
        <source src="https://ik.imagekit.io/ecrp2tqh2/the-hidden-ivy-cafe-moewalls-com.mp4" type="video/mp4" />
      </video>

      {/* Earthy Muted Overlay from Design HTML */}
      <div className="absolute inset-0 bg-[#5A5A40]/25 mix-blend-multiply z-1 pointer-events-none" />

      {/* Lofi Grain Effect from Design HTML */}
      <div className="absolute inset-0 opacity-[0.15] pointer-events-none bg-[url('https://www.transparenttextures.com/patterns/p6.png')] z-10" />

      {/* Subtle Vignette / Amber Vignette shadow */}
      <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_150px_rgba(0,0,0,0.35)] bg-gradient-to-t from-[#13110d]/40 via-transparent to-[#13110d]/40 z-10" />
    </div>
  );
}
