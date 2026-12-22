import type { ClientToServerMessage, ServerToClientMessage } from "@noname/protocol";

export type WsMessageListener = (msg: ServerToClientMessage) => void;
export type WsStatusListener = (connected: boolean) => void;

export class GameWsClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private reconnectTimer: number | null = null;
  private retries = 0;
  private closedByUser = false;
  private readonly messageListeners = new Set<WsMessageListener>();
  private readonly statusListeners = new Set<WsStatusListener>();

  connect(token: string): void {
    this.disconnect();
    this.token = token;
    this.retries = 0;
    this.closedByUser = false;
    this.openSocket();
  }

  disconnect(): void {
    this.closedByUser = true;
    this.token = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.emitStatus(false);
  }

  send(msg: ClientToServerMessage): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  onMessage(listener: WsMessageListener): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  onStatus(listener: WsStatusListener): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  private emitStatus(connected: boolean): void {
    for (const fn of this.statusListeners) fn(connected);
  }

  private openSocket(): void {
    if (!this.token) return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(this.token)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.addEventListener("open", () => {
      if (ws !== this.ws) return;
      this.retries = 0;
      this.emitStatus(true);
    });

    ws.addEventListener("message", (event) => {
      if (ws !== this.ws) return;
      try {
        const parsed = JSON.parse(String(event.data)) as ServerToClientMessage;
        for (const fn of this.messageListeners) fn(parsed);
      } catch {
        // ignore malformed frames
      }
    });

    ws.addEventListener("close", (ev) => {
      if (ws !== this.ws) return;
      this.ws = null;
      this.emitStatus(false);
      if (!this.closedByUser && this.token && ev.code !== 4001) {
        const delay = Math.min(15000, 500 * 2 ** this.retries++) + Math.random() * 300;
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.openSocket();
        }, delay);
      }
    });
  }
}
