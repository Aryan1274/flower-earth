export default function ButterflyOverlay({ active }) {
  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Left glowing butterfly wing edge */}
      <svg
        viewBox="0 0 180 420"
        className="animate-wing-left absolute -left-8 top-1/2 h-[72vh] w-32 -translate-y-1/2 blur-[1px]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="wingGradLeft" cx="15%" cy="50%" r="85%">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#c084fc" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M 0,40 C 120,20 170,135 95,210 C 155,270 115,390 0,380 Z"
          fill="url(#wingGradLeft)"
        />
      </svg>

      {/* Right glowing butterfly wing edge */}
      <svg
        viewBox="0 0 180 420"
        className="animate-wing-right absolute -right-8 top-1/2 h-[72vh] w-32 -translate-y-1/2 blur-[1px]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="wingGradRight" cx="85%" cy="50%" r="85%">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#c084fc" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M 180,40 C 60,20 10,135 85,210 C 25,270 65,390 180,380 Z"
          fill="url(#wingGradRight)"
        />
      </svg>
    </div>
  );
}
