/** One icon family: 16px grid, 1.5 stroke, inherits the text colour */

const PATHS = {
  play: <path d="M4.5 2.8v10.4l8.5-5.2z" fill="currentColor" />,
  pause: <path d="M5 3v10M11 3v10" strokeWidth="2.5" />,
  close: <path d="M4 4l8 8M12 4l-8 8" />,
  back: <path d="M10 3L5 8l5 5" />,
  down: <path d="M4 6l4 4 4-4" />,
  plus: <path d="M8 3.5v9M3.5 8h9" />,
  minus: <path d="M3.5 8h9" />,
  reset: <path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5V5h-2.5" />,
  expand: <path d="M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10" />,
  collapse: <path d="M2.5 6H6V2.5M13.5 6H10V2.5M2.5 10H6v3.5M13.5 10H10v3.5" />,
  tag: <path d="M2.5 4.5h7l4 3.5-4 3.5h-7z" />,
  gained: <path d="M8 4l4.5 7h-9z" fill="currentColor" stroke="none" />,
  lost: <path d="M8 12l4.5-7h-9z" fill="currentColor" stroke="none" />,
  flag: <path d="M4 14V2.5h8.5L10.5 5.5l2 3H4" />,
  lead: <path d="M2.5 5l2.7 3L8 3.5 10.8 8l2.7-3-1 7.5h-9z" />,
  clock: <path d="M8 4.5V8l2.2 1.8M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0z" />,
  out: <path d="M5.5 5.5l5 5M10.5 5.5l-5 5M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0z" />,
  pit: <path d="M5.5 13.5v-11H9a3 3 0 0 1 0 6H5.5" />,
  penalty: <path d="M8 2.5l6 11H2zM8 6.5v3.2M8 11.6v.2" />,
  link: <path d="M6.7 9.3l2.6-2.6M7.5 4.5l1.2-1.2a2.8 2.8 0 0 1 4 4l-1.2 1.2M8.5 11.5l-1.2 1.2a2.8 2.8 0 0 1-4-4l1.2-1.2" />,
  help: <path d="M6 6.2a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.3M8 11.5v.2M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0z" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className ?? ""}`}
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
