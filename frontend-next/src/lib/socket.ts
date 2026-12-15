'use client';

export function getClientApiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
}

export function getSocketWsURL(): string {
  if (typeof window === 'undefined') return '';
  const apiBase = getClientApiBase();
  const baseUrl = apiBase
    ? new URL(apiBase, window.location.origin)
    : new URL(window.location.origin);
  const wsProto = baseUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${baseUrl.host}/socket.io/?EIO=4&transport=websocket`;
}

export interface SocketHandle {
  emit: (event: string, payload: unknown) => void;
  close: () => void;
}

/**
 * Lightweight Engine.IO / Socket.IO v4 WebSocket client compatible with Left2Serve's Go SocketServer.
 */
export function connectSocketIO(
  token: string | null,
  handlers: {
    onConnect?: () => void;
    onEvent?: (eventName: string, payload: unknown) => void;
    onDisconnect?: () => void;
  }
): SocketHandle | null {
  const wsUrl = getSocketWsURL();
  if (!wsUrl || typeof WebSocket === 'undefined') return null;

  let ws: WebSocket | null = null;
  let closedByCaller = false;
  let connected = false;
  const queue: string[] = [];

  try {
    ws = new WebSocket(wsUrl);
  } catch {
    return null;
  }

  ws.onmessage = (evt) => {
    const raw = typeof evt.data === 'string' ? evt.data : '';
    if (!raw) return;

    // Engine.IO OPEN handshake -> send Socket.IO CONNECT packet with JWT
    if (raw.startsWith('0')) {
      const connectPacket = token ? `40${JSON.stringify({ token })}` : '40';
      ws?.send(connectPacket);
      return;
    }

    // Engine.IO PING -> respond PONG
    if (raw === '2') {
      ws?.send('3');
      return;
    }

    // Socket.IO CONNECT ACK
    if (raw.startsWith('40')) {
      connected = true;
      while (queue.length > 0 && ws?.readyState === WebSocket.OPEN) {
        const next = queue.shift();
        if (next) ws.send(next);
      }
      handlers.onConnect?.();
      return;
    }

    // Socket.IO EVENT ("42[\"event\", payload]")
    if (raw.startsWith('42')) {
      try {
        const parsed = JSON.parse(raw.slice(2));
        if (Array.isArray(parsed) && typeof parsed[0] === 'string') {
          handlers.onEvent?.(parsed[0], parsed[1]);
        }
      } catch {
        // Ignore malformed event frame
      }
    }
  };

  ws.onclose = () => {
    connected = false;
    if (!closedByCaller) {
      handlers.onDisconnect?.();
    }
  };

  ws.onerror = () => {
    // Wait for onclose cleanup
  };

  return {
    emit(event: string, payload: unknown) {
      const frame = `42${JSON.stringify([event, payload])}`;
      if (ws && ws.readyState === WebSocket.OPEN && connected) {
        ws.send(frame);
      } else {
        queue.push(frame);
      }
    },
    close() {
      closedByCaller = true;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    },
  };
}
