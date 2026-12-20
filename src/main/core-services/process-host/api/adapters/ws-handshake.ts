import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { PROCESS_HOST_CONSTS } from '../../obj/const';
import type { HandshakeEndpoint } from '../../obj/entity';
import type { HandshakeFactoryPort } from '../ports';

function extractToken(req: IncomingMessage): string | null {
  const url = new URL(req.url ?? '/', `http://${PROCESS_HOST_CONSTS.HOST}`);
  const queryToken = url.searchParams.get('token');
  if (queryToken) {
    return queryToken;
  }
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice('Bearer '.length).trim();
  }
  return null;
}

export function createWsHandshakeFactory(): HandshakeFactoryPort {
  return {
    create(): Promise<HandshakeEndpoint> {
      const token = crypto.randomUUID();
      const wss = new WebSocketServer({
        host: PROCESS_HOST_CONSTS.HOST,
        port: 0,
      });

      const clients = new Set<WebSocket>();
      const listeners = new Set<(data: unknown) => void>();

      wss.on('connection', (ws, req) => {
        if (extractToken(req) !== token) {
          ws.close(1008, 'Unauthorized');
          return;
        }
        clients.add(ws);
        ws.on('message', (raw) => {
          let parsed: unknown = raw.toString('utf8');
          try {
            parsed = JSON.parse(parsed as string);
          } catch {
            // Keep raw string when payload is non-JSON
          }
          for (const listener of listeners) {
            listener(parsed);
          }
        });
        ws.on('close', () => {
          clients.delete(ws);
        });
      });

      return new Promise((resolve, reject) => {
        wss.once('error', reject);
        wss.once('listening', () => {
          const address = wss.address();
          const port =
            typeof address === 'object' && address !== null ? address.port : 0;
          resolve({
            port,
            token,
            send(data) {
              const encoded =
                typeof data === 'string' ? data : JSON.stringify(data);
              let sent = false;
              for (const client of clients) {
                if (client.readyState === client.OPEN) {
                  client.send(encoded);
                  sent = true;
                }
              }
              return sent;
            },
            onMessage(handler) {
              listeners.add(handler);
              return () => listeners.delete(handler);
            },
            close() {
              for (const client of clients) {
                client.close();
              }
              clients.clear();
              return new Promise<void>((done) => wss.close(() => done()));
            },
          });
        });
      });
    },
  };
}
