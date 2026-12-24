import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  Square,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useDeviceStore } from '../../app/DeviceStoreContext';
import { DashboardLayout } from '../../components/DashboardLayout';
import { TrinetraWebRtcClient, type WebRtcStats } from '../../services/webrtcClient';
import type { ActiveSession } from '../../types/trinetra';
import { RemoteInteractionPanel } from '../controls/RemoteInteractionPanel';

export function ScreenViewerPage() {
  const { deviceId } = useParams<{ deviceId: string }>();
  const { user } = useAuth();
  const {
    devices,
    activeSessions,
    controlLogs,
    startSession,
    stopSession,
    updateSessionQuality,
    simulateNetworkDrop,
    reconnectSession,
    appendControlLog,
  } = useDeviceStore();

  const device = devices.find((d) => d.id === deviceId);
  const session = activeSessions.find((s) => s.deviceId === deviceId);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rtcClientRef = useRef<TrinetraWebRtcClient | null>(null);

  const [fitToScreen, setFitToScreen] = useState(true);
  const [audioUnmuted, setAudioUnmuted] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tapMarker, setTapMarker] = useState<{ x: number; y: number } | null>(null);
  const [screenshotNotice, setScreenshotNotice] = useState<string | null>(null);
  const [hasLiveStream, setHasLiveStream] = useState(false);
  const [liveStatus, setLiveStatus] = useState<ActiveSession['status'] | null>(null);
  const [liveStats, setLiveStats] = useState<WebRtcStats | null>(null);

  useEffect(() => {
    if (!session?.sessionToken || !session.iceServers) {
      rtcClientRef.current?.disconnect();
      rtcClientRef.current = null;
      setHasLiveStream(false);
      setLiveStatus(null);
      setLiveStats(null);
      return;
    }

    const client = new TrinetraWebRtcClient(
      session.sessionId,
      session.sessionToken,
      session.iceServers,
      {
        onStatusChange: (status) => setLiveStatus(status),
        onRemoteStream: (stream) => {
          setHasLiveStream(Boolean(stream));
          const videoEl = videoRef.current;
          if (videoEl) {
            videoEl.srcObject = stream;
            if (stream) {
              void videoEl.play().catch(() => {
                setAudioUnmuted(false);
                videoEl.muted = true;
                void videoEl.play().catch(() => undefined);
              });
            }
          }
        },
        onStats: (stats) => setLiveStats(stats),
        onSessionEnded: (reason) => {
          stopSession(session.sessionId, reason);
        },
      }
    );
    rtcClientRef.current = client;
    client.connect();

    return () => {
      client.disconnect();
      rtcClientRef.current = null;
    };
  }, [session?.sessionId, session?.sessionToken, session?.iceServers]);

  if (!device) {
    return (
      <DashboardLayout>
        <div className="rounded-2xl border border-slate-800 bg-navy-900 p-10 text-center space-y-4">
          <h1 className="text-xl font-semibold text-white">Device Not Found</h1>
          <p className="text-sm text-slate-400">
            The requested Android device may have been revoked or removed.
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-azure-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Dashboard
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const effectiveStatus = liveStatus ?? session?.status ?? 'disconnected';
  const effectiveLatency = liveStats?.latencyMs ?? session?.latencyMs ?? 0;
  const effectiveBitrate = liveStats?.bitrateKbps ?? session?.bitrateKbps ?? 0;
  const effectiveFps = liveStats?.fps ?? session?.fps ?? 0;

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      await stageRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  const dispatchControl = (command: string, detail: string, payload?: Record<string, unknown>) => {
    if (payload) {
      rtcClientRef.current?.sendControlCommand(payload);
    }
    appendControlLog(command, detail);
  };

  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const handleStageClick = (e: MouseEvent<HTMLDivElement>) => {
    // Handled by pointer down/up when dragged, or direct click in synthetic/test environments
    if (pointerStartRef.current) return;
    if (!session || effectiveStatus !== 'connected' || !device.accessibilityEnabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const normY = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setTapMarker({ x: normX * 100, y: normY * 100 });
    dispatchControl('tap', `(${normX.toFixed(3)}, ${normY.toFixed(3)})`, {
      type: 'tap',
      x: Number(normX.toFixed(4)),
      y: Number(normY.toFixed(4)),
    });
    window.setTimeout(() => setTapMarker(null), 500);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!session || effectiveStatus !== 'connected' || !device.accessibilityEnabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerStartRef.current = {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
      time: Date.now(),
    };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || !session || effectiveStatus !== 'connected' || !device.accessibilityEnabled) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const endX = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const endY = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const dx = endX - start.x;
    const dy = endY - start.y;

    if (Math.hypot(dx, dy) > 0.04) {
      const durationMs = Math.min(1000, Math.max(120, Date.now() - start.time));
      dispatchControl(
        'swipe',
        `(${start.x.toFixed(2)},${start.y.toFixed(2)})→(${endX.toFixed(2)},${endY.toFixed(2)})`,
        {
          type: 'swipe',
          startX: Number(start.x.toFixed(4)),
          startY: Number(start.y.toFixed(4)),
          endX: Number(endX.toFixed(4)),
          endY: Number(endY.toFixed(4)),
          durationMs,
        }
      );
    } else {
      setTapMarker({ x: endX * 100, y: endY * 100 });
      dispatchControl('tap', `(${endX.toFixed(3)}, ${endY.toFixed(3)})`, {
        type: 'tap',
        x: Number(endX.toFixed(4)),
        y: Number(endY.toFixed(4)),
      });
      window.setTimeout(() => setTapMarker(null), 500);
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!session || effectiveStatus !== 'connected' || !device.accessibilityEnabled) return;
    const deltaY = e.deltaY > 0 ? 0.35 : -0.35;
    dispatchControl('scroll', `deltaY ${deltaY > 0 ? '+' : ''}${deltaY}`, {
      type: 'scroll',
      x: 0.5,
      y: 0.5,
      deltaY,
    });
  };

  const handleScreenshot = () => {
    if (!session) return;
    if (user?.requireScreenshotConsent) {
      const ok = window.confirm(
        `Capture a screenshot of ${device.name}? This action is logged to the session audit record.`
      );
      if (!ok) return;
    }

    const videoEl = videoRef.current;
    if (videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = videoEl.videoWidth;
      canvas.height = videoEl.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      const link = document.createElement('a');
      link.download = `trinetra-${device.id}-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    }

    setScreenshotNotice(
      `Screenshot captured for ${device.name} at ${new Date().toLocaleTimeString()}`
    );
    appendControlLog('screenshot', 'Captured with operator consent');
    window.setTimeout(() => setScreenshotNotice(null), 3500);
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        {/* Top Viewer Toolbar */}
        <div className="rounded-2xl border border-slate-800 bg-navy-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard"
              className="rounded-lg border border-slate-700/80 bg-navy-800 hover:bg-navy-700 p-2 text-slate-300"
              aria-label="Back to devices"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-semibold text-white">{device.name}</h1>
              <p className="text-xs text-slate-400">
                {device.manufacturer} {device.model} · {device.androidVersion}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {session ? (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                    effectiveStatus === 'connected'
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                      : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      effectiveStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  {effectiveStatus === 'connected'
                    ? 'Live WebRTC'
                    : effectiveStatus === 'connecting'
                      ? 'Awaiting Consent...'
                      : 'Reconnecting...'}
                </span>

                <span className="hidden sm:inline font-mono text-xs text-slate-400 px-2">
                  {effectiveLatency}ms · {effectiveBitrate} kbps · {effectiveFps} fps
                </span>

                <select
                  aria-label="Streaming quality"
                  value={session.qualityMode}
                  onChange={(e) => {
                    const q = e.target.value as ActiveSession['qualityMode'];
                    updateSessionQuality(session.sessionId, q);
                    rtcClientRef.current?.sendQualityProfile(q);
                  }}
                  className="rounded-lg border border-slate-700 bg-navy-950 px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="auto">Auto (Adaptive)</option>
                  <option value="1080p">1080p HD</option>
                  <option value="720p">720p Balanced</option>
                  <option value="480p">480p Low Bandwidth</option>
                </select>

                <button
                  type="button"
                  onClick={() => setFitToScreen((f) => !f)}
                  className="rounded-lg border border-slate-700 bg-navy-800 hover:bg-navy-700 px-2.5 py-1.5 text-xs text-slate-200"
                >
                  {fitToScreen ? 'Fit to Screen' : 'Actual Size'}
                </button>

                <button
                  type="button"
                  onClick={() => setAudioUnmuted((m) => !m)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                    audioUnmuted
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-navy-800 hover:bg-navy-700 text-slate-300'
                  }`}
                >
                  {audioUnmuted ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  {audioUnmuted ? 'Audio On' : 'Muted'}
                </button>

                <button
                  type="button"
                  onClick={handleScreenshot}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-navy-800 hover:bg-navy-700 px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Capture
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label="Toggle fullscreen"
                  className="rounded-lg border border-slate-700 bg-navy-800 hover:bg-navy-700 p-1.5 text-slate-200"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>

                {effectiveStatus === 'connected' ? (
                  <button
                    type="button"
                    onClick={() => simulateNetworkDrop(session.sessionId)}
                    title="Preview reconnection handling"
                    className="rounded-lg border border-slate-700 bg-navy-800 hover:bg-navy-700 px-2.5 py-1.5 text-xs text-slate-300"
                  >
                    Test Drop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      reconnectSession(session.sessionId);
                      void rtcClientRef.current?.triggerIceRestart();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-1.5 text-xs font-medium text-amber-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reconnect Now
                  </button>
                )}

                <button
                  id="stop-session-btn"
                  type="button"
                  onClick={() => {
                    rtcClientRef.current?.disconnect();
                    stopSession(session.sessionId);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop Session
                </button>
              </>
            ) : (
              <button
                id="start-session-btn"
                type="button"
                disabled={device.status === 'offline'}
                onClick={() => startSession(device.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-azure-600 hover:bg-azure-500 disabled:opacity-40 px-4 py-2 text-xs font-semibold text-white"
              >
                <Play className="h-3.5 w-3.5" />
                Start Session
              </button>
            )}
          </div>
        </div>

        {screenshotNotice && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            {screenshotNotice}
          </div>
        )}

        {/* Primary Split: Large Screen Viewer + Right Control Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div
            ref={stageRef}
            className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-slate-800 bg-navy-900 p-4 sm:p-6 flex flex-col items-center justify-center min-h-[540px] relative overflow-hidden"
          >
            {session ? (
              effectiveStatus === 'reconnecting' ? (
                <div className="text-center space-y-3 max-w-sm">
                  <WifiOff className="h-10 w-10 text-amber-400 mx-auto" />
                  <h2 className="text-base font-semibold text-white">Connection Interrupted</h2>
                  <p className="text-xs text-slate-400">
                    Attempting automatic ICE / TURN renegotiation with {device.name}...
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      reconnectSession(session.sessionId);
                      void rtcClientRef.current?.triggerIceRestart();
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-azure-600 hover:bg-azure-500 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Resume Stream
                  </button>
                </div>
              ) : (
                <div
                  onClick={handleStageClick}
                  onPointerDown={handlePointerDown}
                  onPointerUp={handlePointerUp}
                  onWheel={handleStageWheel}
                  role="application"
                  aria-label="Remote Android screen stage"
                  className={`relative rounded-[28px] border-4 border-slate-700 bg-navy-950 shadow-2xl overflow-hidden cursor-crosshair select-none transition-all ${
                    fitToScreen ? 'w-[280px] sm:w-[310px] aspect-[9/19.5]' : 'w-[360px] h-[760px]'
                  }`}
                >
                  <video
                    id="webrtc-remote-video"
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted={!audioUnmuted}
                    className={`absolute inset-0 w-full h-full object-contain pointer-events-none transition-opacity ${
                      hasLiveStream ? 'opacity-100 z-10' : 'opacity-0'
                    }`}
                  />

                  {!hasLiveStream && (
                    <div className="absolute inset-0 p-4 flex flex-col justify-between bg-gradient-to-b from-navy-900 to-navy-950">
                      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                        <span>{session.startedAt}</span>
                        <span>{device.networkType}</span>
                      </div>

                      <div className="space-y-3 text-center px-3">
                        <div className="mx-auto h-12 w-12 rounded-2xl bg-azure-600/15 border border-azure-500/30 flex items-center justify-center text-azure-400 font-semibold">
                          T
                        </div>
                        <p className="text-sm font-semibold text-white">{device.name}</p>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          {session.sessionToken
                            ? 'Waiting for Android MediaProjection consent & WebRTC video track...'
                            : 'WebRTC signaling ready. Connect a paired Android device to stream live frames.'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200 text-center">
                        TRINETRA Session Active · Encrypted DTLS-SRTP
                      </div>
                    </div>
                  )}

                  {tapMarker && (
                    <span
                      style={{ left: `${tapMarker.x}%`, top: `${tapMarker.y}%` }}
                      className="absolute z-20 -translate-x-1/2 -translate-y-1/2 h-7 w-7 rounded-full border-2 border-azure-400 bg-azure-400/20 pointer-events-none"
                    />
                  )}
                </div>
              )
            ) : (
              <div className="text-center space-y-3 max-w-md">
                <h2 className="text-lg font-semibold text-white">Session Not Started</h2>
                <p className="text-sm text-slate-400">
                  Click &ldquo;Start Session&rdquo; to request live screen sharing from {device.name}.
                  The Android user must accept the system MediaProjection prompt before frames stream.
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 xl:col-span-3">
            <RemoteInteractionPanel
              authorized={Boolean(session && effectiveStatus === 'connected')}
              accessibilityEnabled={device.accessibilityEnabled}
              logs={controlLogs}
              onCommand={(cmd, detail) => {
                const payload =
                  cmd === 'nav_action'
                    ? { type: 'nav_action', action: detail }
                    : cmd === 'scroll'
                      ? { type: 'scroll', x: 0.5, y: 0.5, deltaY: detail.includes('-') ? -0.35 : 0.35 }
                      : cmd === 'text_input'
                        ? { type: 'text_input', text: detail.replace(/^"|"$/g, '') }
                        : cmd === 'launch_app'
                          ? { type: 'launch_app', packageName: detail }
                          : undefined;
                dispatchControl(cmd, detail, payload);
              }}
            />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
