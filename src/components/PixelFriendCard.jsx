const SPARKLES = [
  { top: '-12px', left: '8%', delay: '0s', color: '#fde047' },
  { top: '-14px', right: '12%', delay: '0.35s', color: '#f9a8d4' },
  { top: '28%', left: '-12px', delay: '0.7s', color: '#67e8f9' },
  { top: '65%', right: '-12px', delay: '0.2s', color: '#fde047' },
  { bottom: '-12px', left: '18%', delay: '0.55s', color: '#c084fc' },
  { bottom: '-10px', right: '22%', delay: '0.9s', color: '#67e8f9' },
];

export default function PixelFriendCard({ friend, flowerColor, alignRight = false }) {
  if (!friend) return null;

  return (
    <div
      className={
        alignRight
          ? 'pointer-events-none fixed bottom-10 right-6 z-30 flex justify-end px-2 sm:right-12'
          : 'pointer-events-none fixed inset-x-0 bottom-8 z-30 flex justify-center px-4'
      }
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-pixel-float pointer-events-auto relative max-w-md border-4 border-amber-200 bg-[#140e29]/95 px-5 py-4 text-white shadow-[0_0_0_4px_#2e1b5b,0_14px_40px_rgba(0,0,0,0.65)]"
        style={{ imageRendering: 'pixelated' }}
      >
        {/* Sparkling Pixel Particles */}
        {SPARKLES.map((sp, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="animate-pixel-sparkle pointer-events-none absolute h-2.5 w-2.5"
            style={{
              top: sp.top,
              bottom: sp.bottom,
              left: sp.left,
              right: sp.right,
              animationDelay: sp.delay,
              backgroundColor: sp.color,
              boxShadow: `0 0 8px ${sp.color}`,
            }}
          />
        ))}

        {/* Header Row */}
        <div className="mb-3 flex items-center justify-between gap-3 border-b-2 border-purple-400/40 pb-2">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 border border-white/60"
              style={{ backgroundColor: flowerColor || '#fb7185' }}
            />
            <span className="font-pixel text-[11px] tracking-wider text-amber-300">
              ★ {friend.name.toUpperCase()} ★
            </span>
          </div>
          <span className="font-pixel border border-pink-300/50 bg-pink-500/20 px-2 py-0.5 text-[9px] text-pink-200">
            {friend.flower.toUpperCase()}
          </span>
        </div>

        {/* Pixel Dedication Message */}
        <p className="font-pixel text-[10px] leading-[1.8] text-sky-100">
          {friend.message}
        </p>
      </div>
    </div>
  );
}
