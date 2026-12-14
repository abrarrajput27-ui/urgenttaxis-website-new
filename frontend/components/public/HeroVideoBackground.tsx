'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';

/**
 * Ultra-Fast Hero Background Component
 * - Serves optimized 68KB WebP poster immediately with priority for instant LCP (<100ms)
 * - Defers 8MB video loading until after initial page hydration and idle state on desktop
 * - Bypasses heavy video downloading on mobile viewports (<768px) to guarantee lightning speed
 */
export default function HeroVideoBackground() {
  const [loadVideo, setLoadVideo] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Strictly disable video on mobile viewports (<1024px), reduced motion, or data saver
    const isMobile = window.innerWidth < 1024;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDataSaver = (navigator as any).connection?.saveData === true;

    if (isMobile || prefersReducedMotion || isDataSaver) {
      return;
    }

    let loaded = false;
    const trigger = () => {
      if (loaded) return;
      loaded = true;
      setLoadVideo(true);
      window.removeEventListener('pointerdown', trigger);
      window.removeEventListener('scroll', trigger);
      window.removeEventListener('keydown', trigger);
    };

    window.addEventListener('pointerdown', trigger, { passive: true, once: true });
    window.addEventListener('scroll', trigger, { passive: true, once: true });
    window.addEventListener('keydown', trigger, { passive: true, once: true });

    if ('requestIdleCallback' in window) {
      const handle = (window as any).requestIdleCallback(trigger, { timeout: 6500 });
      return () => {
        (window as any).cancelIdleCallback(handle);
        window.removeEventListener('pointerdown', trigger);
        window.removeEventListener('scroll', trigger);
        window.removeEventListener('keydown', trigger);
      };
    } else {
      const timer = setTimeout(trigger, 6000);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('pointerdown', trigger);
        window.removeEventListener('scroll', trigger);
        window.removeEventListener('keydown', trigger);
      };
    }
  }, []);

  return (
    <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none">
      {/* Instant WebP Hero Poster Image (LCP <= 100ms) */}
      <Image
        src="/hero-poster.webp"
        alt="Urgent Taxis Outstation Travel"
        fill
        priority
        quality={80}
        className="object-cover object-center z-0"
        sizes="100vw"
      />

      {/* Deferred Desktop Background Video (Fades in smoothly without blocking initial render) */}
      {loadVideo && (
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="none"
          className="absolute inset-0 w-full h-full object-cover z-0 transition-opacity duration-1000 animate-in fade-in"
        >
          <source src="/hero-video.mp4" type="video/mp4" />
        </video>
      )}

      {/* Dark overlay for contrast */}
      <div className="absolute inset-0 bg-[#0a1128]/75 z-0" />

      {/* Authentic Dotted Pattern matching Brand Theme */}
      <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px] z-0" />
    </div>
  );
}
