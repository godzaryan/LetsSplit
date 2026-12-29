/** The mark is drawn at favicon scale, with a gap wide enough to keep the two halves distinct. */
export function SplitMark({ size = 36, moving = false }: { size?: number; moving?: boolean }) {
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width={size} height={size}
    aria-hidden="true" className={moving ? 'split-mark moving' : 'split-mark'}>
    <g className="smile-top">
      <path fill="#6542d8" d="M5 70A49 49 0 0 1 86 18C91 25 81 37 62 42C45 47 15 48 5 70Z" />
      <g fill="#fff" transform="rotate(-16 42 30)">
        <ellipse cx="29" cy="30" rx="4.9" ry="6.6" />
        <ellipse cx="55" cy="29" rx="4.9" ry="6.6" />
      </g>
    </g>
    <g className="smile-base">
      <path fill="#42d5ae" d="M95 30A49 49 0 0 1 14 82C9 75 19 63 38 58C55 53 85 52 95 30Z" />
      <path fill="none" stroke="#29155f" strokeWidth="6.6" strokeLinecap="round"
        d="M39 72C47 82 65 81 70 65" />
    </g>
  </svg>;
}

export function Wordmark() {
  return <span className="wordmark"><SplitMark />LetsSplit</span>;
}

export function Busy({ children }: { children: React.ReactNode }) {
  return <span role="status" className="busy-label">
    <span className="busy-mark"><SplitMark size={19} moving /></span>{children}
  </span>;
}

export function WorkspaceLoader({ label = 'Opening LetsSplit…' }: { label?: string }) {
  return <div className="workspace-loader" role="status">
    <SplitMark moving size={76} />
    <strong>LetsSplit</strong>
    <span>{label}</span>
  </div>;
}

export function DialogLoader() {
  return <div className="dialog-loader"><Busy>Opening…</Busy></div>;
}
