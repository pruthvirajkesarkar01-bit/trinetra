const WS_BASE =
  (import.meta.env.VITE_WS_URL as string | undefined)?.replace(/\/$/, '') ??
  (typeof window !== 'undefined'
    ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`
    : 'ws://localhost:4000/ws');

export interface WebRtcStats {
  latencyMs: number;
  bitrateKbps: number;
  fps: number;
}

export interface WebRtcClientCallbacks {
  onStatusChange: (status: 'connecting' | 'connected' | 'reconnecting' | 'disconnected', detail?: string) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  onStats: (stats: WebRtcStats) => void;
  onDataChannelState?: (open: boolean) => void;
  onSessionEnded?: (reason: string) => void;
}

export class TrinetraWebRtcClient {
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private controlChannel: RTCDataChannel | null = null;
  private remoteStream: MediaStream | null = null;
  private statsTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private closedByUser = false;
  private lastBytesReceived = 0;
  private lastStatsTimestamp = 0;

  constructor(
    private readonly sessionId: string,
    private readonly sessionToken: string,
    private readonly iceServers: RTCIceServer[],
    private readonly callbacks: WebRtcClientCallbacks
  ) {}

  connect() {
    this.closedByUser = false;
    this.openSocket();
  }

  private openSocket() {
    this.callbacks.onStatusChange(this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting');
    const url = `${WS_BASE}?role=web&token=${encodeURIComponent(this.sessionToken)}`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      socket.send(JSON.stringify({ type: 'session_request', sessionId: this.sessionId }));
    };

    socket.onmessage = async (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        await this.handleSignalingMessage(msg);
      } catch {
        // Ignore malformed frame
      }
    };

    socket.onclose = () => {
      if (this.closedByUser) {
        this.callbacks.onStatusChange('disconnected');
        return;
      }
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    this.callbacks.onStatusChange('reconnecting', 'Signaling connection interrupted');
    const delayMs = Math.min(15000, 1000 * 2 ** Math.min(this.reconnectAttempt, 4));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.closedByUser) this.openSocket();
    }, delayMs);
  }

  private async handleSignalingMessage(msg: Record<string, unknown>) {
    switch (msg.type) {
      case 'consent_granted': {
        await this.startPeerConnection();
        break;
      }
      case 'consent_declined': {
        this.callbacks.onSessionEnded?.(
          typeof msg.reason === 'string' ? msg.reason : 'Android user declined screen sharing'
        );
        this.disconnect();
        break;
      }
      case 'sdp_answer': {
        if (this.pc && typeof msg.sdp === 'string') {
          await this.pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
        }
        break;
      }
      case 'ice_candidate': {
        if (this.pc && typeof msg.candidate === 'string') {
          await this.pc.addIceCandidate({
            candidate: msg.candidate,
            sdpMid: typeof msg.sdpMid === 'string' ? msg.sdpMid : null,
            sdpMLineIndex: typeof msg.sdpMLineIndex === 'number' ? msg.sdpMLineIndex : null,
          });
        }
        break;
      }
      case 'session_end':
      case 'emergency_stop': {
        const reason =
          msg.type === 'emergency_stop'
            ? 'Emergency stop triggered on Android'
            : typeof msg.reason === 'string'
              ? msg.reason
              : 'Session ended';
        this.callbacks.onSessionEnded?.(reason);
        this.disconnect();
        break;
      }
      case 'device_unavailable': {
        this.callbacks.onStatusChange('reconnecting', 'Waiting for Android device to come online');
        break;
      }
    }
  }

  private async startPeerConnection() {
    this.cleanupPeer();
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.pc = pc;
    this.remoteStream = new MediaStream();

    pc.addTransceiver('video', { direction: 'recvonly' });
    pc.addTransceiver('audio', { direction: 'recvonly' });

    const dc = pc.createDataChannel('trinetra-control', { ordered: true });
    this.controlChannel = dc;
    dc.onopen = () => this.callbacks.onDataChannelState?.(true);
    dc.onclose = () => this.callbacks.onDataChannelState?.(false);

    pc.ontrack = (event) => {
      const target = this.remoteStream ?? new MediaStream();
      this.remoteStream = target;
      if (!target.getTracks().some((t) => t.id === event.track.id)) {
        target.addTrack(event.track);
      }
      this.callbacks.onRemoteStream(target);
      this.callbacks.onStatusChange('connected');
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'ice_candidate',
            sessionId: this.sessionId,
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
          })
        );
      }
    };

    pc.oniceconnectionstatechange = async () => {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        this.callbacks.onStatusChange('connected');
      } else if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
        this.callbacks.onStatusChange('reconnecting', 'ICE connection interrupted');
        await this.triggerIceRestart();
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (offer.sdp && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'sdp_offer',
          sessionId: this.sessionId,
          sdp: offer.sdp,
        })
      );
    }

    this.startStatsPolling();
  }

  async triggerIceRestart() {
    if (!this.pc || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      const offer = await this.pc.createOffer({ iceRestart: true });
      await this.pc.setLocalDescription(offer);
      if (offer.sdp) {
        this.ws.send(
          JSON.stringify({
            type: 'sdp_offer',
            sessionId: this.sessionId,
            sdp: offer.sdp,
          })
        );
      }
    } catch {
      // Ignore transient ICE restart errors while reconnecting
    }
  }

  sendQualityProfile(quality: 'auto' | '1080p' | '720p' | '480p') {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'quality_profile',
          sessionId: this.sessionId,
          quality,
        })
      );
    }
  }

  sendControlCommand(command: Record<string, unknown>): boolean {
    if (this.controlChannel?.readyState === 'open') {
      this.controlChannel.send(JSON.stringify(command));
      return true;
    }
    return false;
  }

  private startStatsPolling() {
    if (this.statsTimer) window.clearInterval(this.statsTimer);
    this.statsTimer = window.setInterval(async () => {
      if (!this.pc) return;
      try {
        const stats = await this.pc.getStats();
        let bitrateKbps = 0;
        let fps = 0;
        let latencyMs = 0;

        stats.forEach((report) => {
          if (report.type === 'inbound-rtp' && report.kind === 'video') {
            const bytes = Number(report.bytesReceived ?? 0);
            const ts = Number(report.timestamp ?? Date.now());
            if (this.lastStatsTimestamp > 0 && ts > this.lastStatsTimestamp) {
              const dtSec = (ts - this.lastStatsTimestamp) / 1000;
              bitrateKbps = Math.round(((bytes - this.lastBytesReceived) * 8) / (dtSec * 1000));
            }
            this.lastBytesReceived = bytes;
            this.lastStatsTimestamp = ts;
            fps = Math.round(Number(report.framesPerSecond ?? 0));
          }
          if (report.type === 'candidate-pair' && report.state === 'succeeded') {
            const rttSec = Number(report.currentRoundTripTime ?? 0);
            if (rttSec > 0) latencyMs = Math.round(rttSec * 1000);
          }
        });

        this.callbacks.onStats({
          latencyMs,
          bitrateKbps: Math.max(0, bitrateKbps),
          fps,
        });
      } catch {
        // Ignore stats read error on teardown
      }
    }, 2000);
  }

  private cleanupPeer() {
    if (this.statsTimer) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.controlChannel?.close();
    this.controlChannel = null;
    this.pc?.close();
    this.pc = null;
    this.remoteStream = null;
    this.callbacks.onRemoteStream(null);
  }

  disconnect() {
    this.closedByUser = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'session_end', sessionId: this.sessionId }));
    }
    this.ws?.close();
    this.ws = null;
    this.cleanupPeer();
    this.callbacks.onStatusChange('disconnected');
  }
}
