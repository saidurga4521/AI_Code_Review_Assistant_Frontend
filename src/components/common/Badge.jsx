import { Lock, Globe } from 'lucide-react';
import GitHubIcon from './GitHubIcon';

export function SeverityBadge({ level }) {
  const norm = (level || '').toUpperCase();

  const styles = {
    CRITICAL: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    HIGH: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    MEDIUM: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    LOW: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  };

  const currentStyle = styles[norm] || 'bg-slate-700/20 text-slate-400 border-slate-700/30';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-mono font-semibold tracking-wide ${currentStyle}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {norm || 'UNKNOWN'}
    </span>
  );
}

export function StatusBadge({ status }) {
  const norm = (status || '').toUpperCase();

  if (norm === 'READY') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-mono font-medium text-emerald-400">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        READY
      </span>
    );
  }

  if (norm === 'INDEXING') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-mono font-medium text-amber-400 animate-pulse">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        INDEXING
      </span>
    );
  }

  if (norm === 'FAILED') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 text-[11px] font-mono font-medium text-rose-400">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
        FAILED
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-[11px] font-mono font-medium text-slate-400">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
      {norm || 'UNINDEXED'}
    </span>
  );
}

export function ConnectionBadge({ status }) {
  if (!status) return null;
  const norm = status.toUpperCase();

  const styles = {
    CONNECTED: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    DISCONNECTED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    UNINSTALLED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  };

  const dotColors = {
    CONNECTED: 'bg-emerald-400',
    DISCONNECTED: 'bg-amber-400',
    UNINSTALLED: 'bg-rose-400',
  };

  const style = styles[norm] || 'bg-slate-800 text-slate-400 border-slate-700';
  const dot = dotColors[norm] || 'bg-slate-500';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-mono font-medium ${style}`}
    >
      <GitHubIcon className="h-2.5 w-2.5" />
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {norm}
    </span>
  );
}

export function VisibilityBadge({ isPrivate }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
      {isPrivate ? (
        <>
          <Lock className="h-2.5 w-2.5 text-amber-400" />
          <span>Private</span>
        </>
      ) : (
        <>
          <Globe className="h-2.5 w-2.5 text-slate-400" />
          <span>Public</span>
        </>
      )}
    </span>
  );
}
