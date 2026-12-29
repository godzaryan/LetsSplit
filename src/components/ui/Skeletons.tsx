import { Busy } from './Brand';

export function DashboardSkeleton() {
  return <div className="workspace">
    <div className="loading-title"><Busy>Loading groups…</Busy></div>
    <div className="groups-grid" aria-hidden="true">{[1,2].map(i => <div key={i} className="skeleton" style={{height:220}} />)}</div>
  </div>;
}

export function GroupSkeleton() {
  return <div className="workspace">
    <div className="loading-title"><Busy>Loading people and balances…</Busy></div>
    <div className="skeleton skeleton-title" />
    <div className="gallery" aria-hidden="true">{[1,2,3,4].map(i => <div key={i} className="skeleton skeleton-block" />)}</div>
  </div>;
}
