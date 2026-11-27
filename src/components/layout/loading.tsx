export function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-pulse space-y-5">
      <div className="space-y-2">
        <div className="h-6 w-48 rounded-md bg-muted" />
        <div className="h-1 w-10 rounded-full bg-muted" />
        <div className="h-4 w-80 max-w-full rounded bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-72 rounded-xl bg-muted" />
    </div>
  );
}
