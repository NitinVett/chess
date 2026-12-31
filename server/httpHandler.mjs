import {
  cancelHarnessLogin,
  getAllHarnessesStatus,
  getHarnessStatus,
  getLoginSession,
  logoutHarness,
  requestHarnessMove,
  startHarnessLogin,
} from './harnessBridge.mjs';
import { isValidHarnessId } from './harnessRegistry.mjs';

const MAX_BODY_BYTES = 256 * 1024;

function sendJson(res, statusCode, payload) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });

    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });

    req.on('error', reject);
  });
}

/**
 * Handle `/api/harnesses/*` requests. Returns `true` if handled, `false` otherwise.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @returns {Promise<boolean>}
 */
export async function handleHarnessApiRequest(req, res) {
  const rawUrl = req.url || '/';
  if (!rawUrl.startsWith('/api/harnesses')) {
    return false;
  }

  const parsedUrl = new URL(rawUrl, 'http://localhost');
  const pathname = parsedUrl.pathname.replace(/\/+$/, '');
  const method = (req.method || 'GET').toUpperCase();

  try {
    // GET /api/harnesses/status
    if (method === 'GET' && pathname === '/api/harnesses/status') {
      const forceRefresh = parsedUrl.searchParams.get('refresh') === '1';
      const data = await getAllHarnessesStatus({ forceRefresh });
      sendJson(res, 200, data);
      return true;
    }

    // POST /api/harnesses/move
    if (method === 'POST' && pathname === '/api/harnesses/move') {
      const body = await readJsonBody(req);
      const controller = new AbortController();

      // Abort child CLI process if browser cancels the fetch
      const onClose = () => {
        if (!res.writableEnded) {
          controller.abort();
        }
      };
      req.on('close', onClose);
      res.on('close', onClose);

      try {
        const result = await requestHarnessMove(body, controller.signal);
        sendJson(res, 200, result);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          if (!res.writableEnded) {
            sendJson(res, 499, { error: 'Move request cancelled.' });
          }
        } else {
          sendJson(res, 400, {
            error: err instanceof Error ? err.message : 'Failed to generate move.',
          });
        }
      } finally {
        req.off('close', onClose);
        res.off('close', onClose);
      }
      return true;
    }

    // Harness-specific auth routes: /api/harnesses/:id/(login|login-status|login-cancel|logout)
    const authMatch = pathname.match(
      /^\/api\/harnesses\/([a-z0-9-]+)\/(login|login-status|login-cancel|logout)$/
    );
    if (authMatch) {
      const [, harnessId, action] = authMatch;
      if (!isValidHarnessId(harnessId)) {
        sendJson(res, 404, { error: `Unknown harness "${harnessId}".` });
        return true;
      }

      if (action === 'login' && method === 'POST') {
        const body = await readJsonBody(req);
        const session = await startHarnessLogin(harnessId, {
          method: typeof body.method === 'string' ? body.method : undefined,
        });
        sendJson(res, 200, { session });
        return true;
      }

      if (action === 'login-status' && method === 'GET') {
        const session = getLoginSession(harnessId);
        const forceRefresh = !session || session.state !== 'running';
        const status = await getHarnessStatus(harnessId, { forceRefresh });
        sendJson(res, 200, { session, status });
        return true;
      }

      if (action === 'login-cancel' && method === 'POST') {
        const session = cancelHarnessLogin(harnessId);
        sendJson(res, 200, { session });
        return true;
      }

      if (action === 'logout' && method === 'POST') {
        const result = await logoutHarness(harnessId);
        sendJson(res, 200, result);
        return true;
      }
    }

    sendJson(res, 404, { error: 'Harness API route not found.' });
    return true;
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Internal harness bridge error.',
    });
    return true;
  }
}
