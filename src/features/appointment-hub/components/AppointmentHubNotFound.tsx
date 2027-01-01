export function AppointmentHubNotFound() {
  return (
    <main className="flex min-h-dvh items-center bg-[#f2f0eb] px-4 py-10 text-[#0f0f0f]">
      <div className="mx-auto w-full max-w-[500px]">
        <section className="rounded-[10px] border border-[#e0ddd6] bg-white p-5 shadow-[0_2px_8px_rgba(15,15,15,0.04)]">
          <p className="text-[13px] font-medium text-[#888480]">Appointment</p>
          <h1 className="mt-2 text-[28px] font-bold leading-[1.15] tracking-[-0.6px]">
            This appointment link isn’t available
          </h1>
          <p className="mt-3 text-[14px] leading-5 text-[#888480]">
            Check the text from the shop. If you still need help, contact them
            directly.
          </p>
        </section>
      </div>
    </main>
  );
}
