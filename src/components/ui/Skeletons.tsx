export function DashboardSkeleton() {
  return <div className="workspace" aria-label="Loading groups" role="status">
    <div className="groups-grid">{[1,2].map(i => <div key={i} className="skeleton" style={{height:220}} />)}</div>
  </div>;
}

export function GroupSkeleton() {
  return <div className="workspace" aria-label="Loading group" role="status">
    <div className="skeleton skeleton-title" />
    <div className="skeleton skeleton-title" />
    <div className="gallery">{[1,2,3,4].map(i => <div key={i} className="skeleton skeleton-block" />)}</div>
  </div>;
}
