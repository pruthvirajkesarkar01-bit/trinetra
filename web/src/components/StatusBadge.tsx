import type { ConnectionQuality, DeviceStatus } from '../types/trinetra';

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  const styles: Record<DeviceStatus, { dot: string; bg: string; label: string }> = {
    online: {
      dot: 'bg-emerald-400',
      bg: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
      label: 'Online',
    },
    busy: {
      dot: 'bg-azure-400',
      bg: 'bg-azure-500/10 text-azure-300 border-azure-500/25',
      label: 'In Session',
    },
    offline: {
      dot: 'bg-slate-500',
      bg: 'bg-slate-700/30 text-slate-400 border-slate-700/60',
      label: 'Offline',
    },
  };

  const current = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${current.bg}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${current.dot}`} />
      {current.label}
    </span>
  );
}

export function QualityBadge({ quality }: { quality: ConnectionQuality }) {
  const styles: Record<ConnectionQuality, string> = {
    excellent: 'text-emerald-300',
    good: 'text-azure-300',
    fair: 'text-amber-300',
    poor: 'text-rose-300',
    unknown: 'text-slate-400',
  };

  const labels: Record<ConnectionQuality, string> = {
    excellent: 'Excellent',
    good: 'Good',
    fair: 'Fair',
    poor: 'Poor',
    unknown: 'Unavailable',
  };

  return <span className={`text-xs font-medium ${styles[quality]}`}>{labels[quality]}</span>;
}
