interface LiveParticipant {
  clientId: string;
  name: string;
  isOwner: boolean;
  isGuest: boolean;
  status: 'admitted' | 'waiting';
  joinedAt: number;
}

interface LiveMessage {
  id: string;
  senderName: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  modelUsed?: string;
  createdAt: number;
}

interface CfWebSocketPair {
  0: WebSocket;
  1: WebSocket & { accept?: () => void };
}

interface DoStateLike {
  acceptWebSocket?: (ws: WebSocket) => void;
  getWebSockets?: () => WebSocket[];
}

export class ZodiacCollabRoomDO {
  private readonly participants = new Map<WebSocket, LiveParticipant>();
  private readonly messages: LiveMessage[] = [];

  constructor(private readonly state: DoStateLike) {}

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const url = new URL(request.url);
    const clientId = url.searchParams.get('clientId') || `cli-${Date.now()}`;
    const name = (url.searchParams.get('name') || 'Peserta').slice(0, 48);
    const isOwner = url.searchParams.get('isOwner') === '1';
    const isGuest = url.searchParams.get('isGuest') === '1';
    const waiting = url.searchParams.get('waiting') === '1' && !isOwner;

    const PairCtor = (globalThis as unknown as { WebSocketPair: new () => CfWebSocketPair }).WebSocketPair;
    const pair = new PairCtor();
    const clientWs = pair[0];
    const serverWs = pair[1];

    if (typeof this.state.acceptWebSocket === 'function') {
      this.state.acceptWebSocket(serverWs);
    } else if (typeof serverWs.accept === 'function') {
      serverWs.accept();
    }

    const participant: LiveParticipant = {
      clientId,
      name,
      isOwner,
      isGuest,
      status: waiting ? 'waiting' : 'admitted',
      joinedAt: Date.now(),
    };
    this.participants.set(serverWs, participant);

    serverWs.addEventListener('message', (ev) => {
      this.handleMessage(serverWs, String(ev.data));
    });
    serverWs.addEventListener('close', () => {
      this.participants.delete(serverWs);
      this.broadcastPresence();
    });

    if (waiting) {
      serverWs.send(JSON.stringify({ type: 'room:waiting' }));
      this.broadcastWaitingQueue();
    } else {
      serverWs.send(
        JSON.stringify({
          type: 'room:init',
          participants: this.getAdmittedList(),
          waitingQueue: isOwner ? this.getWaitingList() : [],
          messages: this.messages.slice(-80),
        }),
      );
      this.broadcastPresence();
    }

    return new Response(null, { status: 101, webSocket: clientWs } as ResponseInit);
  }

  private handleMessage(ws: WebSocket, raw: string): void {
    const sender = this.participants.get(ws);
    if (!sender) return;

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(payload['type'] ?? '');
    if (type === 'message:send' && sender.status === 'admitted') {
      const content = String(payload['content'] ?? '').trim().slice(0, 4000);
      if (!content) return;
      const msg: LiveMessage = {
        id: String(payload['id'] ?? `cm-${Date.now()}`),
        senderName: sender.name,
        role: 'user',
        content,
        createdAt: Date.now(),
      };
      this.pushAndBroadcastMessage(msg);
    } else if (type === 'ai:broadcast' && sender.status === 'admitted') {
      const content = String(payload['content'] ?? '').trim().slice(0, 8000);
      if (!content) return;
      const msg: LiveMessage = {
        id: String(payload['id'] ?? `cm-ai-${Date.now()}`),
        senderName: 'Cakrawala Zodiak',
        role: 'assistant',
        content,
        modelUsed: payload['modelUsed'] ? String(payload['modelUsed']) : undefined,
        createdAt: Date.now(),
      };
      this.pushAndBroadcastMessage(msg);
    } else if ((type === 'host:admit' || type === 'host:deny') && sender.isOwner) {
      const targetId = String(payload['clientId'] ?? '');
      for (const [sock, p] of this.participants.entries()) {
        if (p.clientId !== targetId || p.status !== 'waiting') continue;
        if (type === 'host:admit') {
          p.status = 'admitted';
          sock.send(
            JSON.stringify({
              type: 'room:init',
              participants: this.getAdmittedList(),
              waitingQueue: [],
              messages: this.messages.slice(-80),
            }),
          );
          this.broadcastPresence();
          this.broadcastWaitingQueue();
        } else {
          sock.send(JSON.stringify({ type: 'room:denied', reason: 'Host menolak permintaan masuk Anda.' }));
          this.participants.delete(sock);
          try {
            sock.close(1000, 'Denied');
          } catch {
            // Ignore
          }
          this.broadcastWaitingQueue();
        }
        break;
      }
    }
  }

  private getAdmittedList(): LiveParticipant[] {
    return Array.from(this.participants.values()).filter((p) => p.status === 'admitted');
  }

  private getWaitingList(): LiveParticipant[] {
    return Array.from(this.participants.values()).filter((p) => p.status === 'waiting');
  }

  private pushAndBroadcastMessage(msg: LiveMessage): void {
    this.messages.push(msg);
    if (this.messages.length > 100) this.messages.shift();
    const frame = JSON.stringify({ type: 'message:new', message: msg });
    for (const [sock, p] of this.participants.entries()) {
      if (p.status === 'admitted') {
        try {
          sock.send(frame);
        } catch {
          // Ignore broken socket
        }
      }
    }
  }

  private broadcastPresence(): void {
    const frame = JSON.stringify({ type: 'presence:update', participants: this.getAdmittedList() });
    for (const [sock, p] of this.participants.entries()) {
      if (p.status === 'admitted') {
        try {
          sock.send(frame);
        } catch {
          // Ignore
        }
      }
    }
  }

  private broadcastWaitingQueue(): void {
    const frame = JSON.stringify({ type: 'room:waiting_update', waitingQueue: this.getWaitingList() });
    for (const [sock, p] of this.participants.entries()) {
      if (p.isOwner && p.status === 'admitted') {
        try {
          sock.send(frame);
        } catch {
          // Ignore
        }
      }
    }
  }
}
