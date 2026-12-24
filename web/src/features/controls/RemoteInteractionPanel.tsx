import { useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bell,
  Circle,
  ExternalLink,
  Keyboard,
  Lock,
  Send,
  Square,
} from 'lucide-react';
import type { ControlLogEntry } from '../../types/trinetra';

interface RemoteInteractionPanelProps {
  authorized: boolean;
  accessibilityEnabled: boolean;
  logs: ControlLogEntry[];
  onCommand: (command: string, detail: string) => void;
}

const SUPPORTED_APPS = [
  { label: 'Android Settings', packageName: 'com.android.settings' },
  { label: 'Chrome Browser', packageName: 'com.android.chrome' },
  { label: 'Files', packageName: 'com.google.android.apps.nbu.files' },
  { label: 'Messages', packageName: 'com.google.android.apps.messaging' },
];

export function RemoteInteractionPanel({
  authorized,
  accessibilityEnabled,
  logs,
  onCommand,
}: RemoteInteractionPanelProps) {
  const [textInput, setTextInput] = useState('');
  const [selectedApp, setSelectedApp] = useState(SUPPORTED_APPS[0].packageName);

  const controlsDisabled = !authorized || !accessibilityEnabled;

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (controlsDisabled || !textInput.trim()) return;
    onCommand('text_input', `"${textInput.trim()}"`);
    setTextInput('');
  };

  return (
    <aside className="rounded-2xl border border-slate-800 bg-navy-900 p-5 flex flex-col gap-5 h-full">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <h2 className="text-sm font-semibold text-white">Remote Interaction</h2>
        <span
          className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
            !controlsDisabled
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
              : 'bg-slate-800 text-slate-400 border-slate-700'
          }`}
        >
          {!controlsDisabled ? 'Authorized' : 'Locked'}
        </span>
      </div>

      {controlsDisabled && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
          <Lock className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            {!authorized
              ? 'Start an authorized session to enable remote interactions.'
              : 'Accessibility permission is disabled on this Android device. View-only mode active.'}
          </span>
        </div>
      )}

      {/* Navigation Controls */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-400">System Navigation</p>
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onCommand('nav_action', 'back')}
            title="Back"
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-700/80 bg-navy-950 hover:bg-navy-800 disabled:opacity-40 py-2.5 text-[11px] text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onCommand('nav_action', 'home')}
            title="Home"
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-700/80 bg-navy-950 hover:bg-navy-800 disabled:opacity-40 py-2.5 text-[11px] text-slate-200"
          >
            <Circle className="h-4 w-4" />
            Home
          </button>
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onCommand('nav_action', 'recents')}
            title="Recents"
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-700/80 bg-navy-950 hover:bg-navy-800 disabled:opacity-40 py-2.5 text-[11px] text-slate-200"
          >
            <Square className="h-4 w-4" />
            Recents
          </button>
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onCommand('nav_action', 'notifications')}
            title="Notifications"
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-700/80 bg-navy-950 hover:bg-navy-800 disabled:opacity-40 py-2.5 text-[11px] text-slate-200"
          >
            <Bell className="h-4 w-4" />
            Shade
          </button>
        </div>
      </div>

      {/* Scroll Controls */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-400">Scroll &amp; Touch</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onCommand('scroll', 'Scroll Up (deltaY -0.35)')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-navy-950 hover:bg-navy-800 disabled:opacity-40 py-2 text-xs text-slate-200"
          >
            <ArrowUp className="h-3.5 w-3.5" />
            Scroll Up
          </button>
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onCommand('scroll', 'Scroll Down (deltaY +0.35)')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-navy-950 hover:bg-navy-800 disabled:opacity-40 py-2 text-xs text-slate-200"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            Scroll Down
          </button>
        </div>
        <p className="text-[11px] text-slate-500">
          Click or tap directly on the live screen stage to dispatch normalized touch gestures.
        </p>
      </div>

      {/* Keyboard Input */}
      <form onSubmit={handleTextSubmit} className="space-y-2">
        <label htmlFor="remote-text-input" className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
          <Keyboard className="h-3.5 w-3.5" />
          Keyboard Input
        </label>
        <div className="flex gap-2">
          <input
            id="remote-text-input"
            type="text"
            disabled={controlsDisabled}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Send text to focused field"
            className="flex-1 min-w-0 rounded-xl border border-slate-700/80 bg-navy-950 px-3 py-2 text-xs text-white placeholder-slate-500 disabled:opacity-40 focus:border-azure-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={controlsDisabled || !textInput.trim()}
            aria-label="Send text"
            className="rounded-xl bg-azure-600 hover:bg-azure-500 disabled:opacity-40 px-3 py-2 text-white"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

      {/* Supported App Launcher */}
      <div className="space-y-2">
        <label htmlFor="app-launch-select" className="block text-xs font-medium text-slate-400">
          Launch Permitted Application
        </label>
        <div className="flex gap-2">
          <select
            id="app-launch-select"
            disabled={controlsDisabled}
            value={selectedApp}
            onChange={(e) => setSelectedApp(e.target.value)}
            className="flex-1 min-w-0 rounded-xl border border-slate-700/80 bg-navy-950 px-3 py-2 text-xs text-white disabled:opacity-40"
          >
            {SUPPORTED_APPS.map((app) => (
              <option key={app.packageName} value={app.packageName}>
                {app.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onCommand('launch_app', selectedApp)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-navy-800 hover:bg-navy-700 disabled:opacity-40 px-3 py-2 text-xs font-medium text-slate-200"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open
          </button>
        </div>
      </div>

      {/* Command Audit Feed */}
      <div className="mt-auto pt-3 border-t border-slate-800/80 space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
          Recent Control Events
        </p>
        <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">No commands dispatched in this session.</p>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg bg-navy-950/80 border border-slate-800/80 px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2"
              >
                <span className="font-mono text-azure-300 truncate">
                  {entry.command}: {entry.detail}
                </span>
                <span className="text-slate-500 shrink-0 font-mono">{entry.timestamp}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
