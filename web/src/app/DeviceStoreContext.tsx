import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  OperationType,
  getFirebaseClientDb,
  handleFirestoreError,
} from '../config/firebase';
import { useAuth } from './AuthContext';
import type {
  ActiveSession,
  ControlLogEntry,
  ManagedDevice,
  PairingRequestState,
  SessionHistoryEntry,
} from '../types/trinetra';

interface DeviceStoreValue {
  devices: ManagedDevice[];
  activeSessions: ActiveSession[];
  history: SessionHistoryEntry[];
  controlLogs: ControlLogEntry[];
  pairingRequest: PairingRequestState | null;
  pairingLoading: boolean;
  pairingError: string | null;
  refreshFromServer: () => Promise<void>;
  startSession: (deviceId: string) => ActiveSession | null;
  stopSession: (sessionId: string, reason?: string) => void;
  updateSessionQuality: (sessionId: string, qualityMode: ActiveSession['qualityMode']) => void;
  simulateNetworkDrop: (sessionId: string) => void;
  reconnectSession: (sessionId: string) => void;
  renameDevice: (deviceId: string, nextName: string) => void;
  revokeDevice: (deviceId: string) => void;
  generatePairingRequest: () => void;
  simulatePairingApproval: (deviceName?: string) => void;
  expirePairingRequest: () => void;
  clearPairingRequest: () => void;
  appendControlLog: (command: string, detail: string) => void;
}

const PREVIEW_DEVICES: ManagedDevice[] = [
  {
    id: 'dev_pixel8_pro',
    name: 'Field Support Pixel 8',
    manufacturer: 'Google',
    model: 'Pixel 8 Pro',
    androidVersion: 'Android 15',
    status: 'online',
    batteryLevel: 84,
    isCharging: true,
    networkType: 'Wi-Fi (5 GHz)',
    quality: 'excellent',
    lastSeenAt: 'Just now',
    accessibilityEnabled: true,
    revoked: false,
  },
  {
    id: 'dev_galaxy_s24',
    name: 'Operations Galaxy S24',
    manufacturer: 'Samsung',
    model: 'SM-S921B',
    androidVersion: 'Android 14',
    status: 'online',
    batteryLevel: 61,
    isCharging: false,
    networkType: '5G Mobile Data',
    quality: 'good',
    lastSeenAt: '2 mins ago',
    accessibilityEnabled: true,
    revoked: false,
  },
  {
    id: 'dev_oneplus_12',
    name: 'QA Lab OnePlus 12',
    manufacturer: 'OnePlus',
    model: 'CPH2581',
    androidVersion: 'Android 14',
    status: 'offline',
    batteryLevel: null,
    isCharging: false,
    networkType: 'Disconnected',
    quality: 'unknown',
    lastSeenAt: 'Yesterday, 19:40',
    accessibilityEnabled: false,
    revoked: false,
  },
];

const PREVIEW_HISTORY: SessionHistoryEntry[] = [
  {
    sessionId: 'sess_9021',
    deviceId: 'dev_pixel8_pro',
    deviceName: 'Field Support Pixel 8',
    startedAt: 'Today, 09:15',
    endedAt: 'Today, 09:28',
    durationLabel: '13m 12s',
    endReason: 'Ended by operator',
  },
  {
    sessionId: 'sess_9018',
    deviceId: 'dev_galaxy_s24',
    deviceName: 'Operations Galaxy S24',
    startedAt: 'Yesterday, 17:04',
    endedAt: 'Yesterday, 17:11',
    durationLabel: '07m 05s',
    endReason: 'Stopped from Android notification',
  },
];

const DeviceStoreContext = createContext<DeviceStoreValue | null>(null);

export function DeviceStoreProvider({ children }: { children: ReactNode }) {
  const { user, authMode, getIdToken, apiClient } = useAuth();
  const [devices, setDevices] = useState<ManagedDevice[]>(() =>
    authMode === 'firebase' ? [] : PREVIEW_DEVICES
  );
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [history, setHistory] = useState<SessionHistoryEntry[]>(() =>
    authMode === 'firebase' ? [] : PREVIEW_HISTORY
  );
  const [controlLogs, setControlLogs] = useState<ControlLogEntry[]>([]);
  const [pairingRequest, setPairingRequest] = useState<PairingRequestState | null>(null);
  const [pairingLoading, setPairingLoading] = useState<boolean>(false);
  const [pairingError, setPairingError] = useState<string | null>(null);

  const refreshFromServer = useCallback(async () => {
    const token = await getIdToken();
    if (!token) return;
    try {
      const [devRes, histRes, actRes] = await Promise.all([
        apiClient.listDevices(),
        apiClient.listSessionHistory(),
        apiClient.listActiveSessions(),
      ]);
      if (Array.isArray(devRes.devices)) {
        setDevices(devRes.devices as ManagedDevice[]);
      }
      if (Array.isArray(actRes.sessions)) {
        setActiveSessions(actRes.sessions as ActiveSession[]);
      }
      if (Array.isArray(histRes.history)) {
        setHistory(
          (histRes.history as Array<{
            sessionId: string;
            deviceId: string;
            deviceName: string;
            startedAt: string;
            endedAt: string;
            durationSeconds: number;
            endReason: string;
          }>).map((h) => ({
            sessionId: h.sessionId,
            deviceId: h.deviceId,
            deviceName: h.deviceName,
            startedAt: new Date(h.startedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            endedAt: new Date(h.endedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            durationLabel: `${h.durationSeconds}s`,
            endReason: h.endReason,
          }))
        );
      }
    } catch {
      // Preserve existing state if offline
    }
  }, [apiClient, getIdToken]);

  useEffect(() => {
    if (!user) {
      if (authMode === 'firebase') {
        setDevices([]);
        setActiveSessions([]);
        setHistory([]);
      }
      return;
    }

    void refreshFromServer();

    const db = getFirebaseClientDb();
    if (!db || authMode !== 'firebase') return;

    const q = query(
      collection(db, 'devices'),
      where('ownerId', '==', user.uid),
      where('revoked', '==', false)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const nextDevices = snap.docs.map((d) => d.data() as ManagedDevice);
        setDevices(nextDevices);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'devices');
      }
    );

    return () => unsub();
  }, [user, authMode, refreshFromServer]);

  const startSession = (deviceId: string): ActiveSession | null => {
    const device = devices.find((d) => d.id === deviceId && !d.revoked);
    if (!device || device.status === 'offline') return null;

    const existing = activeSessions.find((s) => s.deviceId === deviceId);
    if (existing) return existing;

    const session: ActiveSession = {
      sessionId: `sess_${Date.now().toString(36)}`,
      deviceId: device.id,
      deviceName: device.name,
      startedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      qualityMode: 'auto',
      latencyMs: device.quality === 'excellent' ? 38 : 64,
      bitrateKbps: device.quality === 'excellent' ? 3200 : 1850,
      fps: 30,
      remoteControlEnabled: device.accessibilityEnabled,
      status: 'connected',
    };

    setActiveSessions((prev) => [...prev, session]);
    setDevices((prev) =>
      prev.map((d) => (d.id === deviceId ? { ...d, status: 'busy', lastSeenAt: 'Active now' } : d))
    );

    void getIdToken().then((token) => {
      if (!token) return;
      apiClient
        .startSession(deviceId)
        .then((res) => {
          setActiveSessions((prev) =>
            prev.map((s) =>
              s.deviceId === deviceId
                ? {
                    ...s,
                    sessionId: res.session.sessionId,
                    sessionToken: res.sessionToken,
                    iceServers: res.iceServers,
                  }
                : s
            )
          );
        })
        .catch(() => undefined);
    });

    return session;
  };

  const stopSession = (sessionId: string, reason = 'Ended by operator') => {
    const target = activeSessions.find((s) => s.sessionId === sessionId);
    if (!target) return;

    setActiveSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
    setDevices((prev) =>
      prev.map((d) =>
        d.id === target.deviceId ? { ...d, status: 'online', lastSeenAt: 'Just now' } : d
      )
    );
    setHistory((prev) => [
      {
        sessionId: target.sessionId,
        deviceId: target.deviceId,
        deviceName: target.deviceName,
        startedAt: target.startedAt,
        endedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        durationLabel: 'Active session',
        endReason: reason,
      },
      ...prev,
    ]);

    void getIdToken().then((token) => {
      if (token) {
        apiClient.endSession(sessionId, reason).catch(() => undefined);
      }
    });
  };

  const updateSessionQuality = (
    sessionId: string,
    qualityMode: ActiveSession['qualityMode']
  ) => {
    const bitrateMap: Record<ActiveSession['qualityMode'], number> = {
      auto: 2800,
      '1080p': 4200,
      '720p': 2200,
      '480p': 950,
    };
    setActiveSessions((prev) =>
      prev.map((s) =>
        s.sessionId === sessionId
          ? { ...s, qualityMode, bitrateKbps: bitrateMap[qualityMode] }
          : s
      )
    );
  };

  const simulateNetworkDrop = (sessionId: string) => {
    setActiveSessions((prev) =>
      prev.map((s) =>
        s.sessionId === sessionId ? { ...s, status: 'reconnecting', fps: 0 } : s
      )
    );
  };

  const reconnectSession = (sessionId: string) => {
    setActiveSessions((prev) =>
      prev.map((s) =>
        s.sessionId === sessionId ? { ...s, status: 'connected', fps: 30, latencyMs: 44 } : s
      )
    );
  };

  const renameDevice = (deviceId: string, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, name: trimmed } : d)));
    void getIdToken().then((token) => {
      if (token) {
        apiClient.renameDevice(deviceId, trimmed).catch(() => undefined);
      }
    });
  };

  const revokeDevice = (deviceId: string) => {
    setActiveSessions((prev) => prev.filter((s) => s.deviceId !== deviceId));
    setDevices((prev) => prev.filter((d) => d.id !== deviceId));
    void getIdToken().then((token) => {
      if (token) {
        apiClient.revokeDevice(deviceId).catch(() => undefined);
      }
    });
  };

  const generatePairingRequest = useCallback(() => {
    setPairingError(null);

    if (authMode === 'local') {
      const pairingId = `pair_${Math.random().toString(36).slice(2, 10)}`;
      const nonce = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      const expiresAt = Date.now() + 120 * 1000;
      const req: PairingRequestState = {
        pairingId,
        qrPayload: JSON.stringify({
          v: 1,
          app: 'TRINETRA',
          pairingId,
          nonce,
          expiresAt,
        }),
        expiresAt,
        status: 'pending',
      };
      setPairingRequest(req);
      return;
    }

    setPairingLoading(true);
    setPairingRequest(null);
    void getIdToken()
      .then((token) => {
        if (!token) {
          throw new Error('Authentication session not ready. Please sign in again.');
        }
        return apiClient.createPairingRequest();
      })
      .then((remote) => {
        setPairingRequest({
          pairingId: remote.pairingId,
          qrPayload: remote.qrPayload,
          expiresAt: remote.expiresAt,
          status: 'pending',
        });
      })
      .catch((err) => {
        setPairingError(err instanceof Error ? err.message : 'Unable to generate pairing QR code');
      })
      .finally(() => {
        setPairingLoading(false);
      });
  }, [authMode, apiClient, getIdToken]);

  useEffect(() => {
    if (!pairingRequest || pairingRequest.status !== 'pending') return;
    let cancelled = false;

    const timer = window.setInterval(() => {
      void getIdToken().then((token) => {
        if (!token || cancelled) return;
        apiClient
          .getPairingStatus(pairingRequest.pairingId)
          .then((statusRes) => {
            if (cancelled) return;
            if (statusRes.status === 'approved') {
              setPairingRequest((prev) =>
                prev
                  ? {
                      ...prev,
                      status: 'approved',
                      approvedDeviceName: statusRes.approvedDeviceName ?? 'Android Device',
                    }
                  : null
              );
              void refreshFromServer();
            } else if (statusRes.status === 'expired' || statusRes.status === 'rejected') {
              setPairingRequest((prev) => (prev ? { ...prev, status: 'expired' } : null));
            }
          })
          .catch(() => undefined);
      });
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [pairingRequest, apiClient, getIdToken, refreshFromServer]);

  const simulatePairingApproval = (deviceName = 'Nothing Phone (2)') => {
    if (
      !pairingRequest ||
      pairingRequest.status === 'expired' ||
      pairingRequest.status === 'approved'
    ) {
      return;
    }
    const newId = `dev_${Date.now().toString(36)}`;
    const newDevice: ManagedDevice = {
      id: newId,
      name: deviceName,
      manufacturer: 'Android',
      model: deviceName,
      androidVersion: 'Android 15',
      status: 'online',
      batteryLevel: 92,
      isCharging: false,
      networkType: 'Wi-Fi',
      quality: 'excellent',
      lastSeenAt: 'Just now',
      accessibilityEnabled: true,
      revoked: false,
    };
    setDevices((prev) => [newDevice, ...prev]);
    setPairingRequest((prev) =>
      prev ? { ...prev, status: 'approved', approvedDeviceName: deviceName } : null
    );
  };

  const expirePairingRequest = () => {
    setPairingRequest((prev) =>
      prev && prev.status === 'pending' ? { ...prev, status: 'expired' } : prev
    );
  };

  const clearPairingRequest = () => setPairingRequest(null);

  const appendControlLog = (command: string, detail: string) => {
    setControlLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        command,
        detail,
      },
      ...prev.slice(0, 24),
    ]);
  };

  return (
    <DeviceStoreContext.Provider
      value={{
        devices,
        activeSessions,
        history,
        controlLogs,
        pairingRequest,
        pairingLoading,
        pairingError,
        refreshFromServer,
        startSession,
        stopSession,
        updateSessionQuality,
        simulateNetworkDrop,
        reconnectSession,
        renameDevice,
        revokeDevice,
        generatePairingRequest,
        simulatePairingApproval,
        expirePairingRequest,
        clearPairingRequest,
        appendControlLog,
      }}
    >
      {children}
    </DeviceStoreContext.Provider>
  );
}

export function useDeviceStore() {
  const ctx = useContext(DeviceStoreContext);
  if (!ctx) throw new Error('useDeviceStore must be used inside DeviceStoreProvider');
  return ctx;
}
