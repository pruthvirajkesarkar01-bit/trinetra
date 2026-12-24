import { EventEmitter } from 'node:events';

export class SignalingControlBus extends EventEmitter {
  notifyDeviceRevoked(deviceId: string) {
    this.emit('device_revoked', deviceId);
  }

  notifyUserLogoutAll(uid: string) {
    this.emit('user_logout_all', uid);
  }

  notifySessionEnded(sessionId: string, reason: string) {
    this.emit('session_ended', { sessionId, reason });
  }
}
