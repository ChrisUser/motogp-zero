import type { ReactNode } from "react";

/** Placeholder block. The pulse stops when reduced motion is requested. */
export function Bone({ className = "" }: { className?: string }) {
  return <span className={`block rounded bg-surface-elevated motion-safe:animate-pulse ${className}`} />;
}

const times = (n: number, render: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => render(i));

/** Announces the wait once and hides the shapes from assistive technology */
export function Loading({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={label} className={className}>
      <div aria-hidden="true" className="contents">{children}</div>
    </div>
  );
}

const WIDTHS = ["w-36", "w-28", "w-40", "w-32"];

export function ListSkeleton({ label, rows = 7 }: { label: string; rows?: number }) {
  return (
    <Loading label={label}>
      {times(rows, (i) => (
        <div key={i} className="flex h-14 items-center justify-between gap-4 border-b border-border-subtle px-3">
          <span className="space-y-1.5"><Bone className={`h-3.5 ${WIDTHS[i % 4]}`} /><Bone className="h-2.5 w-24" /></span>
          <Bone className="h-3 w-16" />
        </div>
      ))}
    </Loading>
  );
}

export function TableSkeleton({ label, rows = 10 }: { label: string; rows?: number }) {
  return (
    <Loading label={label} className="pt-7">
      {times(rows, (i) => (
        <div key={i} className="flex h-8 items-center gap-3 border-t border-border-subtle px-3">
          <Bone className="h-3 w-4" /><Bone className={`h-3 ${WIDTHS[i % 4]}`} /><span className="flex-1" /><Bone className="h-3 w-8" /><Bone className="h-3 w-8" />
        </div>
      ))}
    </Loading>
  );
}

export function ChartSkeleton({ label }: { label: string }) {
  return (
    <Loading label={label} className="flex h-full min-h-40 flex-col gap-4 p-3">
      <div className="flex gap-3"><Bone className="h-6 w-28" /><Bone className="h-6 w-28" /></div>
      <div className="flex flex-1 flex-col justify-between">{times(5, (i) => <Bone key={i} className="h-px" />)}</div>
    </Loading>
  );
}

function TimingShape() {
  return (
    <div className="pt-9">
      {times(22, (i) => (
        <div key={i} className="flex h-9 items-center gap-2.5 px-3">
          <Bone className="h-3 w-4" /><Bone className="size-7 !rounded-full" /><Bone className={`h-3 ${WIDTHS[i % 4]}`} /><span className="flex-1" /><Bone className="h-3 w-14" /><Bone className="h-3 w-14" />
        </div>
      ))}
    </div>
  );
}

export const ReplayBarSkeleton = () => (
  <Loading label="Loading replay" className="flex h-[52px] shrink-0 items-center gap-3 border-t border-border-subtle bg-surface px-3">
    <div className="flex w-full items-center gap-3"><Bone className="h-8 w-28" /><Bone className="h-3 w-16" /><Bone className="h-1.5 flex-1" /><Bone className="h-3 w-24" /></div>
  </Loading>
);

/** Same layout as the dashboard, so nothing jumps when the data arrives */
export function DashboardSkeleton() {
  return (
    <main className="min-h-0 flex-1 overflow-hidden">
      <Loading label="Loading session" className="h-full lg:grid lg:grid-cols-[25.5rem_minmax(0,1fr)]">
        <div className="h-full overflow-hidden border-border-subtle lg:border-r"><TimingShape /></div>
        <div className="hidden min-h-0 grid-rows-[minmax(0,1fr)_auto_minmax(15rem,34%)] lg:grid">
          <div className="flex min-h-0 flex-col">
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <svg viewBox="0 0 300 160" className="h-3/5 w-3/5 motion-safe:animate-pulse" fill="none" stroke="var(--surface-elevated)" strokeWidth={7} strokeLinejoin="round">
                <path d="M40 120 C10 100 30 40 80 45 S130 95 165 70 S190 15 240 25 S290 80 250 100 S190 95 160 125 S70 140 40 120Z" />
              </svg>
            </div>
            <div className="flex h-[52px] items-center gap-3 border-t border-border-subtle bg-surface px-3"><Bone className="h-8 w-28" /><Bone className="h-1.5 flex-1" /><Bone className="h-3 w-24" /></div>
          </div>
          <div className="flex items-center gap-3 border-t border-border-subtle px-4 py-3">
            <Bone className="size-14 !rounded-full" /><span className="space-y-2"><Bone className="h-4 w-40" /><Bone className="h-3 w-52" /></span>
          </div>
          <div className="grid min-h-0 grid-cols-[3fr_2fr] overflow-hidden border-t border-border-subtle">
            {times(2, (k) => (
              <div key={k} className="border-border-subtle first:border-r">
                <div className="flex h-9 items-center gap-4 border-b border-border-subtle px-3">{times(3, (i) => <Bone key={i} className="h-3 w-16" />)}</div>
                {times(6, (i) => <div key={i} className="flex h-9 items-center gap-4 px-3"><Bone className="h-3 w-20" /><Bone className={`h-3 ${WIDTHS[i % 4]}`} /></div>)}
              </div>
            ))}
          </div>
        </div>
      </Loading>
    </main>
  );
}
