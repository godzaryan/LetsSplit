import type { ReactNode } from 'react';

type IconProps = { size?: number; color?: string; className?: string };

// Use currentColor so active tabs, category tints and high contrast modes share one drawing.
function flat(name: string, drawing: ReactNode) {
  function Icon({size = 20, color = 'currentColor', className = ''}: IconProps) {
    return <svg className={`flat-icon ${className}`} width={size} height={size} viewBox="0 0 24 24"
      aria-hidden="true" fill={color}>{drawing}</svg>;
  }
  Icon.displayName = name;
  return Icon;
}

export const PeopleIcon = flat('People', <>
  <g className="secondary-ink">
    <circle cx="16.7" cy="8" r="3.65" />
    <path d="M14 13q8-2 9 5.8c.1 1.2-.6 1.8-1.8 1.8h-4.1Q17.9 16 14 13Z" />
  </g>
  <circle cx="8.6" cy="7.4" r="4.2" />
  <path d="M1 18.8c.8-4.1 3.7-6.1 7.6-6.1s6.8 2 7.5 6.1c.2 1.3-.6 2.2-1.9 2.2H3c-1.3 0-2.2-.9-2-2.2Z" />
</>);

export const ReceiptIcon = flat('Receipt',
  <path fillRule="evenodd" d="M3.5 5A3 3 0 0 1 6.5 2h11a3 3 0 0 1 3 3v15.5c0 1.3-1.1 1.9-2.2 1.2L16 20l-3 1.8c-.7.4-1.3.4-2 0L8 20l-2.3 1.7c-1.1.7-2.2.1-2.2-1.2ZM8 7a1 1 0 0 0 0 2h8a1 1 0 0 0 0-2Zm0 5a1 1 0 0 0 0 2h5a1 1 0 0 0 0-2Z" />
);

export const CalendarIcon = flat('Calendar', <>
  <path className="secondary-ink" d="M2 8V7a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v1Z" />
  <rect x="6" y="1.5" width="2.5" height="5" rx="1.25" /><rect x="15.5" y="1.5" width="2.5" height="5" rx="1.25" />
  <path fillRule="evenodd" d="M2 9.5h20V18a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4ZM7 13a1.4 1.4 0 1 0 .01 0Zm5 0a1.4 1.4 0 1 0 .01 0Zm5 0a1.4 1.4 0 1 0 .01 0Z" />
</>);

export const BasketIcon = flat('Basket', <>
  <path className="secondary-ink" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" d="m5.5 10 4-7m9 7-4-7" />
  <path fillRule="evenodd" d="M2 9h20a1.4 1.4 0 0 1 .2 2.8l-1.8 7.3a3 3 0 0 1-3 2.3H6.6a3 3 0 0 1-3-2.3l-1.8-7.3A1.4 1.4 0 0 1 2 9ZM8.5 13a1 1 0 0 0-1 1l.4 3.8a1 1 0 0 0 2-.2L9.5 14a1 1 0 0 0-1-1Zm7 0a1 1 0 0 1 1 1l-.4 3.8a1 1 0 0 1-2-.2l.4-3.6a1 1 0 0 1 1-1Z" />
</>);

export const HouseIcon = flat('House',
  <path d="M10 2.7a3 3 0 0 1 4 0l8 7.2c1.4 1.2.5 3.1-1 3.1h-1v5.7a3 3 0 0 1-3 3h-3v-6a2 2 0 0 0-4 0v6H7a3 3 0 0 1-3-3V13H3c-1.5 0-2.4-1.9-1-3.1Z" />
);
export const DiningIcon = flat('Dining', <>
  <path d="M3 3a1 1 0 0 1 2 0v5h1V3a1 1 0 0 1 2 0v5h1V3a1 1 0 0 1 2 0v6c0 2-1 3.1-2.5 3.7v7.8a1.5 1.5 0 0 1-3 0v-7.8C4 12.1 3 11 3 9Z" />
  <path className="secondary-ink" d="M14 8c0-3.4 1.7-6 4-6s4 2.6 4 6c0 2.4-1 4-2.5 4.6v7.9a1.5 1.5 0 0 1-3 0v-7.9C15 12 14 10.4 14 8Z" />
</>);
export const PowerIcon = flat('Power', <path d="M13 1.7c.8-1 2.2-.2 2 1L13.6 10H20a1.2 1.2 0 0 1 .9 2L11 22.3c-.8 1-2.2.2-2-1l1.4-7.3H4a1.2 1.2 0 0 1-.9-2Z" />);
export const WalletIcon = flat('Wallet', <>
  <path className="secondary-ink" d="M2 8V6a3 3 0 0 1 2.3-2.8L15 1.5c2-.3 3 1 3 2.5v4Z"/>
  <path d="M2 6h17q3 0 3 3v2h-5a3 3 0 0 0 0 6h5v1q0 3-3 3H5q-3 0-3-3Z"/><rect x="16" y="12.5" width="7" height="3" rx="1.5" />
</>);
export const TravelIcon = flat('Travel', <>
  <path className="secondary-ink" d="M7 4q0-2 2-2h6q2 0 2 2v3h-2V4H9v3H7ZM5 18h3v3a1.5 1.5 0 0 1-3 0Zm11 0h3v3a1.5 1.5 0 0 1-3 0Z"/>
  <path fillRule="evenodd" d="M5 6h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Zm1 2v10h2V8Zm10 0v10h2V8Z" />
</>);
