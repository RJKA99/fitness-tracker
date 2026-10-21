import { useEffect, useRef } from 'react';

// "Add to Home Screen" on iOS keeps the page's WebView suspended in the
// background instead of unmounting it, so React Router never re-runs the
// mount effect that fetches a page's data — reopening the app can show
// stale numbers (e.g. today's kcal total) until something else triggers a
// reload. Re-run `refetch` whenever the tab/app is foregrounded again.
export function useRefetchOnForeground(refetch: () => void) {
  const refetchRef = useRef(refetch);
  refetchRef.current = refetch;

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') refetchRef.current();
    }
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, []);
}
