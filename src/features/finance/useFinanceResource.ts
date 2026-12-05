import { useEffect, useState } from "react";

/** One finance API read with loading / error / retry - the shape every finance card shares. */
export function useFinanceResource<T>(fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let stale = false;
    fetcher()
      .then((res) => {
        if (!stale) setData(res);
      })
      .catch(() => {
        if (!stale) setError(true);
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
    // The fetcher is a module-level API function; only a retry reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadToken]);

  const retry = () => {
    setLoading(true);
    setError(false);
    setReloadToken((t) => t + 1);
  };

  return { data, loading, error, retry };
}
