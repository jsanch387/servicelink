import type { WebsiteEmbedMode } from '../buildEmbedInstall';

interface WebsiteEmbedStageProps {
  mode: WebsiteEmbedMode;
  /** Public booking address without the protocol, shown on the link preview. */
  bookingHost: string;
}

function PageMarks() {
  return (
    <div className="flex items-center gap-3 px-4 pt-4">
      <div className="h-2 w-14 rounded-full bg-white/25" />
      <div className="ml-auto h-2 w-8 rounded-full bg-white/15" />
      <div className="h-2 w-8 rounded-full bg-white/10" />
    </div>
  );
}

function BookForm({ compact = false }: { compact?: boolean }) {
  const row = compact ? 'h-6' : 'h-8';
  return (
    <div
      className={`rounded-2xl border border-white/[0.08] bg-[#0f0f0f] p-3 ${
        compact ? 'w-[200px] shadow-[0_16px_40px_rgba(0,0,0,0.45)]' : 'w-full'
      }`}
    >
      <p className="text-sm font-semibold text-white">Book</p>
      <div className="mt-3 space-y-2">
        <div className={`${row} rounded-[10px] bg-white/[0.06]`} />
        <div
          className={`${row} rounded-[10px] border border-white/80 bg-white/[0.04]`}
        />
        <div className={`${row} rounded-[10px] bg-white/[0.06]`} />
      </div>
    </div>
  );
}

export function WebsiteEmbedStage({
  mode,
  bookingHost,
}: WebsiteEmbedStageProps) {
  return (
    <div
      className="overflow-hidden rounded-[22px] border border-white/20 bg-[#2c2c2c]"
      aria-hidden
    >
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <span className="h-2 w-2 rounded-full bg-white/35" />
        <span className="h-2 w-2 rounded-full bg-white/25" />
        <span className="h-2 w-2 rounded-full bg-white/15" />
        <span className="mx-auto text-xs text-white/55">yourwebsite.com</span>
      </div>

      <div className="relative h-56 bg-[#111] sm:h-64">
        {mode === 'inline' ? (
          <div className="flex h-full flex-col px-4 py-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-white/80">
                Home
              </span>
              <span className="text-[11px] text-white/35">About</span>
            </div>
            <p className="mt-4 text-[11px] leading-4 text-white/40">
              Mobile detailing, at your driveway.
            </p>
            <div className="mt-3 rounded-[10px] border border-white/15 bg-white/[0.04] px-2.5 py-2">
              <p className="text-xs font-semibold text-white">Book</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <span className="rounded-[8px] border border-white/80 px-2 py-1.5 text-[10px] text-white">
                  Interior
                </span>
                <span className="rounded-[8px] bg-white/[0.06] px-2 py-1.5 text-[10px] text-white/55">
                  Exterior
                </span>
              </div>
            </div>
            <p className="mt-3 text-[11px] leading-4 text-white/30">
              Open daily. We come to you.
            </p>
          </div>
        ) : null}

        {mode === 'popup' ? (
          <>
            <PageMarks />
            <div className="px-4 pt-4">
              <span className="inline-flex rounded-[10px] bg-white px-3 py-1.5 text-xs font-semibold text-black">
                Book now
              </span>
            </div>
            <div className="absolute inset-x-0 bottom-0 top-24 bg-black/50" />
            <div className="absolute inset-x-0 bottom-3 flex justify-center">
              <BookForm compact />
            </div>
          </>
        ) : null}

        {mode === 'floating' ? (
          <>
            <PageMarks />
            <div className="absolute inset-0 bg-black/50" />
            <div className="absolute inset-0 flex items-center justify-center">
              <BookForm compact />
            </div>
            <span className="absolute bottom-3 right-3 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">
              Book now
            </span>
          </>
        ) : null}

        {mode === 'link' ? (
          <>
            <PageMarks />
            <div className="px-4 pt-6">
              <span className="inline-flex rounded-[10px] border border-white/30 px-3 py-1.5 text-xs font-medium text-white">
                Book now
              </span>
              <p className="mt-3 max-w-full truncate font-mono text-xs text-white/55">
                {bookingHost}
              </p>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
