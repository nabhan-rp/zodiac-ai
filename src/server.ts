import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { WebSocketServer, WebSocket as NodeWebSocket } from 'ws';
import { EdgeEnv } from '../cloudflare/cloudflare-types';
import { handleEdgeApiRequest } from '../cloudflare/edge-api';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.set('trust proxy', 1);

const angularApp = new AngularNodeAppEngine();

function buildLocalEdgeEnv(): EdgeEnv {
  return {
    APP_URL: process.env['APP_URL'] || 'http://localhost:3000',
    GEMINI_API_KEY: process.env['GEMINI_API_KEY'],
    OIDC_ISSUER: process.env['OIDC_ISSUER'] || 'https://accounts.vz.gay',
    OIDC_CLIENT_ID: process.env['OIDC_CLIENT_ID'],
    OIDC_CLIENT_SECRET: process.env['OIDC_CLIENT_SECRET'],
    OIDC_SCOPES: process.env['OIDC_SCOPES'] || 'openid profile email',
    TURNSTILE_SITE_KEY: process.env['TURNSTILE_SITE_KEY'] || '0x4AAAAAABk9t2x7S5vY3K2P',
    TURNSTILE_SECRET_KEY: process.env['TURNSTILE_SECRET_KEY'],
    BRAVE_API_KEY: process.env['BRAVE_API_KEY'],
    AZURE_SPEECH_KEY: process.env['AZURE_SPEECH_KEY'],
    AZURE_SPEECH_REGION: process.env['AZURE_SPEECH_REGION'],
    HF_API_TOKEN: process.env['HF_API_TOKEN'],
    UNUL_INFERENCE_URL: process.env['UNUL_INFERENCE_URL'],
    UNUL_INFERENCE_MODEL: process.env['UNUL_INFERENCE_MODEL'],
    UNUL_INFERENCE_API_KEY: process.env['UNUL_INFERENCE_API_KEY'],
    CF_ACCOUNT_ID: process.env['CF_ACCOUNT_ID'],
    CF_AI_SEARCH_INDEX: process.env['CF_AI_SEARCH_INDEX'],
    CF_API_TOKEN: process.env['CF_API_TOKEN'],
  };
}

// Local WebSocket Hub (parity with ZodiacCollabRoomDO)
interface LocalPeer {
  clientId: string;
  name: string;
  isOwner: boolean;
  isGuest: boolean;
  status: 'admitted' | 'waiting';
  joinedAt: number;
}
interface LocalRoomState {
  peers: Map<NodeWebSocket, LocalPeer>;
  messages: Record<string, unknown>[];
}
const localRooms = new Map<string, LocalRoomState>();
const wss = new WebSocketServer({ noServer: true });

wss.on('connection', (ws: NodeWebSocket, req) => {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const match = reqUrl.pathname.match(/\/collab\/rooms\/([^/]+)\/ws$/);
  const roomId = match ? decodeURIComponent(match[1]) : 'default';

  let room = localRooms.get(roomId);
  if (!room) {
    room = { peers: new Map(), messages: [] };
    localRooms.set(roomId, room);
  }

  const peer: LocalPeer = {
    clientId: reqUrl.searchParams.get('clientId') || `cli-${Date.now()}`,
    name: (reqUrl.searchParams.get('name') || 'Peserta').slice(0, 48),
    isOwner: reqUrl.searchParams.get('isOwner') === '1',
    isGuest: reqUrl.searchParams.get('isGuest') === '1',
    status: reqUrl.searchParams.get('waiting') === '1' && reqUrl.searchParams.get('isOwner') !== '1' ? 'waiting' : 'admitted',
    joinedAt: Date.now(),
  };
  room.peers.set(ws, peer);

  const admitted = () => Array.from(room!.peers.values()).filter((p) => p.status === 'admitted');
  const waiting = () => Array.from(room!.peers.values()).filter((p) => p.status === 'waiting');
  const sendAdmitted = (payload: unknown) => {
    const str = JSON.stringify(payload);
    for (const [sock, p] of room!.peers.entries()) {
      if (p.status === 'admitted' && sock.readyState === NodeWebSocket.OPEN) sock.send(str);
    }
  };
  const sendHostsWaiting = () => {
    const str = JSON.stringify({ type: 'room:waiting_update', waitingQueue: waiting() });
    for (const [sock, p] of room!.peers.entries()) {
      if (p.isOwner && p.status === 'admitted' && sock.readyState === NodeWebSocket.OPEN) sock.send(str);
    }
  };

  if (peer.status === 'waiting') {
    ws.send(JSON.stringify({ type: 'room:waiting' }));
    sendHostsWaiting();
  } else {
    ws.send(
      JSON.stringify({
        type: 'room:init',
        participants: admitted(),
        waitingQueue: peer.isOwner ? waiting() : [],
        messages: room.messages.slice(-80),
      }),
    );
    sendAdmitted({ type: 'presence:update', participants: admitted() });
  }

  ws.on('message', (buf) => {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(buf.toString()) as Record<string, unknown>;
    } catch {
      return;
    }
    const type = String(data['type'] ?? '');
    if (type === 'message:send' && peer.status === 'admitted') {
      const content = String(data['content'] ?? '').trim().slice(0, 4000);
      if (!content) return;
      const msg = {
        id: String(data['id'] ?? `cm-${Date.now()}`),
        senderName: peer.name,
        role: 'user',
        content,
        createdAt: Date.now(),
      };
      room!.messages.push(msg);
      sendAdmitted({ type: 'message:new', message: msg });
    } else if (type === 'ai:broadcast' && peer.status === 'admitted') {
      const content = String(data['content'] ?? '').trim().slice(0, 8000);
      if (!content) return;
      const msg = {
        id: String(data['id'] ?? `cm-ai-${Date.now()}`),
        senderName: 'Cakrawala Zodiak',
        role: 'assistant',
        content,
        modelUsed: data['modelUsed'] ? String(data['modelUsed']) : undefined,
        createdAt: Date.now(),
      };
      room!.messages.push(msg);
      sendAdmitted({ type: 'message:new', message: msg });
    } else if ((type === 'host:admit' || type === 'host:deny') && peer.isOwner) {
      const targetId = String(data['clientId'] ?? '');
      for (const [sock, p] of room!.peers.entries()) {
        if (p.clientId !== targetId || p.status !== 'waiting') continue;
        if (type === 'host:admit') {
          p.status = 'admitted';
          sock.send(
            JSON.stringify({
              type: 'room:init',
              participants: admitted(),
              waitingQueue: [],
              messages: room!.messages.slice(-80),
            }),
          );
          sendAdmitted({ type: 'presence:update', participants: admitted() });
          sendHostsWaiting();
        } else {
          sock.send(JSON.stringify({ type: 'room:denied', reason: 'Host menolak permintaan masuk Anda.' }));
          room!.peers.delete(sock);
          sock.close();
          sendHostsWaiting();
        }
        break;
      }
    }
  });

  ws.on('close', () => {
    room!.peers.delete(ws);
    sendAdmitted({ type: 'presence:update', participants: admitted() });
    sendHostsWaiting();
  });
});

// Handle WebSocket upgrades before Angular SSR
app.use((req, res, next) => {
  if (
    req.headers.upgrade?.toLowerCase() === 'websocket' &&
    /\/api\/collab\/rooms\/[^/]+\/ws/.test(req.url)
  ) {
    wss.handleUpgrade(req, req.socket, Buffer.alloc(0), (ws) => {
      wss.emit('connection', ws, req);
    });
    return;
  }
  next();
});

// Bridge /api/*, /zodiak/api/*, /auth/callback, and SEO/AI-crawler endpoints to Edge API handler
const SEO_CRAWLER_RE =
  /^(\/zodiak)?\/(llms|llms\.txt|llms-full|llms-full\.txt|llms-ful\.txt|llvm|llvm\.txt|llvm-full|llvm-full\.txt|lllvm-full|robots\.txt|sitemap\.xml)\/?$/i;

app.use(express.raw({ type: '*/*', limit: '15mb' }));
app.use(async (req, res, next) => {
  const isApiOrCallback =
    req.path.startsWith('/api/') ||
    req.path.startsWith('/zodiak/api/') ||
    req.path === '/auth/callback' ||
    req.path === '/zodiak/auth/callback' ||
    SEO_CRAWLER_RE.test(req.path);

  if (!isApiOrCallback) {
    next();
    return;
  }

  try {
    const proto = req.protocol || 'http';
    const host = req.get('host') || 'localhost:3000';
    const fullUrl = `${proto}://${host}${req.originalUrl}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === 'string') headers.set(k, v);
      else if (Array.isArray(v)) headers.set(k, v.join(', '));
    }

    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const bodyBuf = hasBody && Buffer.isBuffer(req.body) && req.body.length > 0 ? req.body : undefined;

    const webReq = new Request(fullUrl, {
      method: req.method,
      headers,
      body: bodyBuf ? new Uint8Array(bodyBuf) : undefined,
    });

    const webRes = await handleEdgeApiRequest(webReq, buildLocalEdgeEnv());
    if (!webRes) {
      next();
      return;
    }

    res.status(webRes.status);
    webRes.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        res.append('Set-Cookie', value);
      } else {
        res.setHeader(key, value);
      }
    });
    const outBuf = Buffer.from(await webRes.arrayBuffer());
    res.send(outBuf);
  } catch (err) {
    next(err);
  }
});

app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] || 3000);
  const server = createServer(app);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Cakrawala Zodiak server listening on http://0.0.0.0:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
