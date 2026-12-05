import { useEffect, useState } from 'react';

export default function useHealth() {
  const [status, setStatus] = useState('loading');
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setStatus(d.status))
      .catch(() => setStatus('error'));
  }, []);
  return status;
}