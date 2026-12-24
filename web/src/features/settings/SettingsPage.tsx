import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, LogOut, Pencil, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useDeviceStore } from '../../app/DeviceStoreContext';
import { DashboardLayout } from '../../components/DashboardLayout';
import { DeviceStatusBadge } from '../../components/StatusBadge';

export function SettingsPage() {
  const { user, updateProfileSettings, logoutAllDevices } = useAuth();
  const { devices, activeSessions, history, renameDevice, revokeDevice, stopSession } =
    useDeviceStore();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [savedNotice, setSavedNotice] = useState(false);
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [deviceDraftName, setDeviceDraftName] = useState('');
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);

  const handleSaveAccount = () => {
    updateProfileSettings({ displayName: displayName.trim() || user?.displayName });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleLogoutAll = () => {
    logoutAllDevices();
    navigate('/login');
  };

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">Settings &amp; Security</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage account preferences, authorized devices, active sessions, and audit history.
          </p>
        </div>

        {/* Account & Security Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-slate-800 bg-navy-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Account Settings</h2>
            <div>
              <label htmlFor="settings-name" className="block text-xs font-medium text-slate-400 mb-1.5">
                Operator Name
              </label>
              <input
                id="settings-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-navy-950 px-3.5 py-2 text-sm text-white focus:border-azure-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Authenticated Email
              </label>
              <input
                type="email"
                disabled
                value={user?.email ?? ''}
                className="w-full rounded-xl border border-slate-800 bg-navy-950/60 px-3.5 py-2 text-sm text-slate-400 cursor-not-allowed"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSaveAccount}
                className="rounded-xl bg-azure-600 hover:bg-azure-500 px-4 py-2 text-xs font-semibold text-white"
              >
                Save Account
              </button>
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                  <Check className="h-3.5 w-3.5" /> Saved
                </span>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-navy-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-azure-400" />
              <h2 className="text-base font-semibold text-white">Security Controls</h2>
            </div>

            <div className="flex items-center justify-between gap-4 py-2 border-b border-slate-800/80">
              <div>
                <p className="text-sm font-medium text-slate-200">Session Token Timeout</p>
                <p className="text-xs text-slate-400">Auto-expire inactive remote sessions</p>
              </div>
              <select
                aria-label="Session timeout"
                value={user?.sessionTimeoutMinutes ?? 30}
                onChange={(e) =>
                  updateProfileSettings({ sessionTimeoutMinutes: Number(e.target.value) })
                }
                className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-1.5 text-xs text-white"
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-4 py-2 border-b border-slate-800/80">
              <div>
                <p className="text-sm font-medium text-slate-200">Screenshot Consent Prompt</p>
                <p className="text-xs text-slate-400">Require explicit confirmation before capture</p>
              </div>
              <input
                type="checkbox"
                aria-label="Require screenshot consent"
                checked={user?.requireScreenshotConsent ?? true}
                onChange={(e) =>
                  updateProfileSettings({ requireScreenshotConsent: e.target.checked })
                }
                className="h-4 w-4 accent-azure-500"
              />
            </div>

            <div className="pt-2">
              {confirmLogoutAll ? (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 space-y-2.5">
                  <p className="text-xs text-rose-200">
                    Revoke refresh tokens and terminate all web and Android sessions immediately?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      id="confirm-logout-all-btn"
                      type="button"
                      onClick={handleLogoutAll}
                      className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Confirm Logout All
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmLogoutAll(false)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  id="logout-all-btn"
                  type="button"
                  onClick={() => setConfirmLogoutAll(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout From All Devices
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Registered Devices */}
        <section className="rounded-2xl border border-slate-800 bg-navy-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Registered Devices</h2>
          <div className="divide-y divide-slate-800/80">
            {devices.map((device) => (
              <div
                key={device.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  {editingDeviceId === device.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={deviceDraftName}
                        onChange={(e) => setDeviceDraftName(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-navy-950 px-2.5 py-1 text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          renameDevice(device.id, deviceDraftName);
                          setEditingDeviceId(null);
                        }}
                        className="rounded-lg bg-azure-600 px-2.5 py-1 text-xs font-medium text-white"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-medium text-white">{device.name}</span>
                      <DeviceStatusBadge status={device.status} />
                    </div>
                  )}
                  <p className="text-xs text-slate-400">
                    {device.manufacturer} {device.model} · {device.androidVersion} · ID:{' '}
                    <span className="font-mono">{device.id}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDeviceId(device.id);
                      setDeviceDraftName(device.name);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-navy-800 hover:bg-navy-700 px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => revokeDevice(device.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-xs text-rose-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Revoke
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Active Sessions */}
        <section className="rounded-2xl border border-slate-800 bg-navy-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Active Sessions</h2>
          {activeSessions.length === 0 ? (
            <p className="text-xs text-slate-400">No active screen-sharing sessions right now.</p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {activeSessions.map((session) => (
                <div
                  key={session.sessionId}
                  className="py-3 flex items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <p className="font-medium text-white">{session.deviceName}</p>
                    <p className="text-xs text-slate-400 font-mono">
                      {session.sessionId} · Started {session.startedAt} · Expires {session.expiresAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => stopSession(session.sessionId, 'Revoked from Settings')}
                    className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200"
                  >
                    Terminate
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Session History */}
        <section className="rounded-2xl border border-slate-800 bg-navy-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Session History</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Device</th>
                  <th className="py-2.5 pr-4 font-medium">Started</th>
                  <th className="py-2.5 pr-4 font-medium">Ended</th>
                  <th className="py-2.5 pr-4 font-medium">Duration</th>
                  <th className="py-2.5 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {history.map((entry) => (
                  <tr key={entry.sessionId}>
                    <td className="py-2.5 pr-4 font-medium text-white">{entry.deviceName}</td>
                    <td className="py-2.5 pr-4">{entry.startedAt}</td>
                    <td className="py-2.5 pr-4">{entry.endedAt}</td>
                    <td className="py-2.5 pr-4 font-mono">{entry.durationLabel}</td>
                    <td className="py-2.5 text-slate-400">{entry.endReason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
