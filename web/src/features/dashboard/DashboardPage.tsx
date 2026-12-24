import { Link, useNavigate } from 'react-router-dom';
import {
  Battery,
  BatteryCharging,
  Clock,
  MonitorPlay,
  Plus,
  PowerOff,
  Signal,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { useDeviceStore } from '../../app/DeviceStoreContext';
import { DashboardLayout } from '../../components/DashboardLayout';
import { DeviceStatusBadge, QualityBadge } from '../../components/StatusBadge';

export function DashboardPage() {
  const { devices, activeSessions, startSession, stopSession } = useDeviceStore();
  const navigate = useNavigate();

  const onlineCount = devices.filter((d) => d.status !== 'offline').length;

  const handleConnect = (deviceId: string) => {
    const session = startSession(deviceId);
    if (session) {
      navigate(`/viewer/${deviceId}`);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-white tracking-tight">Registered Devices</h1>
            <p className="mt-1 text-sm text-slate-400">
              Monitor device readiness, battery telemetry, and initiate authorized screen sessions.
            </p>
          </div>
          <Link
            id="add-device-btn"
            to="/pair"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-azure-600 hover:bg-azure-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add New Device
          </Link>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-800/90 bg-navy-900 p-5">
            <p className="text-xs font-medium text-slate-400">Paired Devices</p>
            <p className="mt-2 text-2xl font-semibold font-mono text-white">{devices.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-800/90 bg-navy-900 p-5">
            <p className="text-xs font-medium text-slate-400">Online &amp; Reachable</p>
            <p className="mt-2 text-2xl font-semibold font-mono text-emerald-300">{onlineCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-800/90 bg-navy-900 p-5">
            <p className="text-xs font-medium text-slate-400">Active Support Sessions</p>
            <p className="mt-2 text-2xl font-semibold font-mono text-azure-400">
              {activeSessions.length}
            </p>
          </div>
        </div>

        {/* Device Grid */}
        {devices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-navy-900/50 p-12 text-center">
            <Smartphone className="h-10 w-10 text-slate-500 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-white">No paired devices yet</h2>
            <p className="mt-1 text-sm text-slate-400 max-w-md mx-auto">
              Pair your Android phone using a single-use QR code to start remote screen viewing.
            </p>
            <Link
              to="/pair"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-azure-600 hover:bg-azure-500 px-4 py-2 text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" />
              Pair First Device
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {devices.map((device) => {
              const activeSession = activeSessions.find((s) => s.deviceId === device.id);
              const isOffline = device.status === 'offline';

              return (
                <article
                  key={device.id}
                  className="rounded-2xl border border-slate-800/90 bg-navy-900 p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-navy-800 border border-slate-700/70 flex items-center justify-center text-azure-400 shrink-0">
                          <Smartphone className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-base font-semibold text-white truncate">
                            {device.name}
                          </h2>
                          <p className="text-xs text-slate-400 truncate">
                            {device.manufacturer} {device.model} · {device.androidVersion}
                          </p>
                        </div>
                      </div>
                      <DeviceStatusBadge status={device.status} />
                    </div>

                    <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800/80">
                      <div className="space-y-1">
                        <dt className="text-slate-400 flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5" />
                          Last seen
                        </dt>
                        <dd className="font-medium text-slate-200">{device.lastSeenAt}</dd>
                      </div>

                      <div className="space-y-1">
                        <dt className="text-slate-400 flex items-center gap-1.5">
                          {device.isCharging ? (
                            <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Battery className="h-3.5 w-3.5" />
                          )}
                          Battery
                        </dt>
                        <dd className="font-medium font-mono text-slate-200">
                          {device.batteryLevel !== null
                            ? `${device.batteryLevel}%${device.isCharging ? ' (Charging)' : ''}`
                            : 'Unavailable'}
                        </dd>
                      </div>

                      <div className="space-y-1">
                        <dt className="text-slate-400 flex items-center gap-1.5">
                          <Wifi className="h-3.5 w-3.5" />
                          Network
                        </dt>
                        <dd className="font-medium text-slate-200 truncate">{device.networkType}</dd>
                      </div>

                      <div className="space-y-1">
                        <dt className="text-slate-400 flex items-center gap-1.5">
                          <Signal className="h-3.5 w-3.5" />
                          Quality
                        </dt>
                        <dd>
                          <QualityBadge quality={device.quality} />
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex items-center gap-2.5 pt-2 border-t border-slate-800/80">
                    {activeSession ? (
                      <>
                        <button
                          type="button"
                          onClick={() => navigate(`/viewer/${device.id}`)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-azure-600 hover:bg-azure-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                        >
                          <MonitorPlay className="h-4 w-4" />
                          Open Viewer
                        </button>
                        <button
                          id={`disconnect-${device.id}`}
                          type="button"
                          onClick={() => stopSession(activeSession.sessionId)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-200 transition-colors"
                        >
                          <PowerOff className="h-4 w-4" />
                          Disconnect
                        </button>
                      </>
                    ) : (
                      <button
                        id={`connect-${device.id}`}
                        type="button"
                        disabled={isOffline}
                        onClick={() => handleConnect(device.id)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-azure-600 hover:bg-azure-500 disabled:bg-navy-800 disabled:text-slate-500 disabled:border disabled:border-slate-800 px-4 py-2 text-xs font-semibold text-white transition-colors"
                      >
                        <MonitorPlay className="h-4 w-4" />
                        {isOffline ? 'Device Offline' : 'Connect'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
