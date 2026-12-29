'use client';

import { useEffect, useId, useRef } from 'react';

// Encode the inward deflection of a rounded glass edge in the red and green
// channels. The flat center is neutral. Only the capsule's geometry is sampled.
function edgeMap(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const image = ctx.createImageData(width, height);
  const radius = height / 2;
  const bevel = Math.min(12, radius * .55);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x + .5 - Math.max(radius, Math.min(width - radius, x + .5));
      const dy = y + .5 - radius;
      const distance = Math.hypot(dx, dy);
      const slope = Math.max(0, Math.min(1, 1 - (radius - distance) / bevel));
      // Bend the viewing ray from air into glass (refractive index 1.5).
      const angle = Math.asin(slope) - Math.asin(slope / 1.5);
      const offset = 127 * Math.tan(angle) / Math.max(1, distance);
      const i = (y * width + x) * 4;
      image.data[i] = 128 - dx * offset;
      image.data[i + 1] = 128 - dy * offset;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

export default function GlassSurface({ className }: { className: string }) {
  const id = useId();
  const surface = useRef<HTMLSpanElement>(null);
  const map = useRef<SVGFEImageElement>(null);

  useEffect(() => {
    const element = surface.current;
    if (!element || !window.ResizeObserver) return;
    // Reuse the map throughout a gesture. Transforms don't trigger this observer.
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      const image = edgeMap(Math.round(width), Math.round(height));
      if (!image || !map.current) return;
      map.current.setAttribute('href', image);
      element.style.setProperty('--bend', `url("#${id}")`);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [id]);

  return <span className={`glass-surface ${className}`} aria-hidden="true" ref={surface}>
    <svg width="0" height="0" focusable="false">
      <defs>
        <filter id={id} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage ref={map} preserveAspectRatio="none" result="edge" />
          <feDisplacementMap in="SourceGraphic" in2="edge" scale="22" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
    <span className="glass-optics" />
    <span className="glass-light" />
  </span>;
}
