import { useEffect, useState } from 'react';

/**
 * Pure silent portrait-to-landscape rotate gate for phones.
 * Zero text, zero warnings, zero buttons — only a blank midnight screen
 * with a smooth animated rotating-phone motion icon until rotated.
 */
export function RotateGate() {
  const [needsRotate, setNeedsRotate] = useState(false);

  useEffect(() => {
    const check = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      // Show only when portrait AND phone/small-tablet sized
      const isPortrait = h > w;
      const isMobileWidth = w <= 920;
      setNeedsRotate(isPortrait && isMobileWidth);
    };

    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!needsRotate) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#03060f]"
      aria-hidden="false"
    >
      <div className="rotate-phone-stage relative flex h-44 w-44 items-center justify-center">
        {/* Delicate curved rotation motion arc */}
        <svg
          viewBox="0 0 120 120"
          className="rotate-arc-pulse absolute inset-0 h-full w-full"
          fill="none"
        >
          <path
            d="M 32 28 A 44 44 0 0 1 92 42"
            stroke="rgba(255, 224, 152, 0.58)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="6 6"
          />
          <path
            d="M 85 39 L 94 44 L 91 33"
            stroke="rgba(255, 232, 172, 0.85)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Smoothly rotating minimal phone outline */}
        <svg
          viewBox="0 0 80 120"
          className="rotate-phone-icon h-20 w-20 text-[#fff3d6]"
          fill="none"
        >
          <rect
            x="16"
            y="10"
            width="48"
            height="100"
            rx="10"
            stroke="currentColor"
            strokeWidth="3.2"
          />
          <line
            x1="31"
            y1="20"
            x2="49"
            y2="20"
            stroke="rgba(255, 224, 152, 0.55)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle
            cx="40"
            cy="98"
            r="3"
            fill="rgba(255, 224, 152, 0.72)"
          />
        </svg>
      </div>
    </div>
  );
}
