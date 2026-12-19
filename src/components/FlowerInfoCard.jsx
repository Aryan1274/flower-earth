export default function FlowerInfoCard({ flower }) {
  if (!flower) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-7 z-30 flex justify-center px-4">
      <div
        className="pointer-events-auto flex max-w-md items-center gap-3.5 rounded-2xl border border-white/15 bg-slate-950/65 px-5 py-3.5 shadow-[0_10px_35px_rgba(0,0,0,0.5)] backdrop-blur-xl transition-all duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <span
          className="h-3.5 w-3.5 shrink-0 rounded-full shadow-[0_0_14px_currentColor]"
          style={{
            backgroundColor: flower.color,
            color: flower.color,
          }}
        />
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h3 className="text-sm font-semibold tracking-wide text-white">
              {flower.name}
            </h3>
            {flower.hindiName && (
              <span className="text-xs font-medium text-sky-200/85">
                ({flower.hindiName})
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-200/85">
            {flower.description}
          </p>
        </div>
      </div>
    </div>
  );
}
