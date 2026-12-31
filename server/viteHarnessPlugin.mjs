import { handleHarnessApiRequest } from './httpHandler.mjs';

/**
 * Vite plugin that attaches the local AI harness bridge (`/api/harnesses/*`)
 * to both `vite dev` and `vite preview` servers.
 */
export function chessHarnessPlugin() {
  const attachMiddleware = (middlewares) => {
    middlewares.use((req, res, next) => {
      if (!req.url || !req.url.startsWith('/api/harnesses')) {
        next();
        return;
      }
      void handleHarnessApiRequest(req, res).then((handled) => {
        if (!handled && !res.writableEnded) {
          next();
        }
      });
    });
  };

  return {
    name: 'chess-agent-arena-harness-bridge',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}
