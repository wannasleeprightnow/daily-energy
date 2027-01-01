export function QueryNotice({ children, retry }: { children: string; retry: () => void }) {
  return (
    <div className="space-y-2 rounded-input border border-danger/40 bg-card p-3 text-bodySm" role="alert">
      <p className="text-on">{children}</p>
      <button className="min-h-11 rounded-input px-3 text-accent underline active:opacity-60" type="button" onClick={retry}>Повторить</button>
    </div>
  );
}
