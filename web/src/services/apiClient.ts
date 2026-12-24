const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiClient {
  constructor(private readonly getToken: () => Promise<string | null>) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.getToken();
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type') && init.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      throw new Error((payload as { error?: string }).error || `Request failed (${res.status})`);
    }
    return (await res.json()) as T;
  }

  getMe() {
    return this.request<{ user: { uid: string; email: string; displayName: string } }>('/api/auth/me');
  }

  logoutAll() {
    return this.request<{ ok: boolean }>('/api/auth/logout-all', { method: 'POST' });
  }

  listDevices() {
    return this.request<{ devices: unknown[] }>('/api/devices');
  }

  renameDevice(deviceId: string, name: string) {
    return this.request<{ device: unknown }>(`/api/devices/${deviceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  }

  revokeDevice(deviceId: string) {
    return this.request<{ ok: boolean }>(`/api/devices/${deviceId}`, {
      method: 'DELETE',
    });
  }

  startSession(deviceId: string) {
    return this.request<{
      session: { sessionId: string; startedAt: string; expiresAt: string };
      sessionToken: string;
      iceServers: RTCIceServer[];
    }>('/api/sessions/start', {
      method: 'POST',
      body: JSON.stringify({ deviceId }),
    });
  }

  endSession(sessionId: string, reason?: string) {
    return this.request<{ ok: boolean }>(`/api/sessions/${sessionId}/end`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  listActiveSessions() {
    return this.request<{ sessions: unknown[] }>('/api/sessions/active');
  }

  listSessionHistory() {
    return this.request<{ history: unknown[] }>('/api/sessions/history');
  }

  createPairingRequest() {
    return this.request<{ pairingId: string; expiresAt: number; qrPayload: string }>(
      '/api/pairing/create',
      { method: 'POST' }
    );
  }

  getPairingStatus(pairingId: string) {
    return this.request<{
      pairingId: string;
      status: 'pending' | 'approved' | 'expired' | 'rejected';
      expiresAt: number;
      approvedDeviceId: string | null;
      approvedDeviceName?: string;
    }>(`/api/pairing/${pairingId}/status`);
  }
}

export async function requestDevToken(email: string, displayName?: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/api/auth/dev-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, displayName }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string };
    return data.token ?? null;
  } catch {
    return null;
  }
}
