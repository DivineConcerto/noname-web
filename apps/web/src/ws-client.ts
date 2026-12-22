import type { ClientToServerMessage, ServerToClientMessage } from "@noname/protocol";

export type WsMessageListener = (msg: ServerToClientMessage) => void;
export type WsStatusListener = (connected: boolean) => void;

export class GameWsClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private reconnectTimer: number | null = null;
  private closedByUser = false;
  private readonly messageListeners = new Set<WsMessageListener>();
  private readonly statusListeners = new Set<WsStatusListener>();

  connect(token: string): void {
    this.token = token;
    this.closedByUser = false;
    this.openSocket();
  }

  disconnect(): void {
    this.closedByUser = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.emitStatus(false);
  }

  send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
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
      this.emitStatus(true);
    });

    ws.addEventListener("message", (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as ServerToClientMessage;
        for (const fn of this.messageListeners) fn(parsed);
      } catch {
        // ignore malformed frames
      }
    });

    ws.addEventListener("close", () => {
      this.emitStatus(false);
      if (!this.closedByUser && this.token) {
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 2000);
      }
    });
  }
}
