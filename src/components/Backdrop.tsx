/**
 * Deep #09090b base with static GPU-cached radial light + grain.
 * Static layers ensure `backdrop-blur-xl` on glass cards is cached on the GPU
 * and never triggers continuous 60fps backdrop re-blurring.
 */
export function Backdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 isolate transform-gpu overflow-hidden bg-base [contain:strict]">
      <div className="absolute -left-48 -top-56 h-[620px] w-[620px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.12),transparent_65%)]" />
      <div className="absolute -right-40 top-24 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(212,212,216,0.09),transparent_65%)]" />
      <div className="absolute -bottom-64 left-1/3 h-[560px] w-[760px] rounded-full bg-[radial-gradient(ellipse,rgba(161,161,170,0.09),transparent_65%)]" />
      <div className="noise absolute inset-0 opacity-[0.028]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.55))]" />
    </div>
  );
}
