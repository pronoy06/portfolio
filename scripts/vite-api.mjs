/* Runs the Vercel functions in api/ inside `npm run dev`, so the post box can be tested
 * locally exactly as it will work on Vercel. Dev server only; the build ignores it.
 *
 * Secrets come from .env.local (never uploaded: .gitignore covers .env.*).
 */
import { loadEnv } from 'vite';
import { Readable } from 'node:stream';

const ROUTES = { '/api/note': '/api/note.js' };

export default function localApi() {
  return {
    name: 'local-api',
    apply: 'serve',
    configureServer(server) {
      // Give the functions the same server-side variables Vercel would (not just VITE_ ones).
      const env = loadEnv(server.config.mode, server.config.root, '');
      for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v;

      server.middlewares.use(async (req, res, next) => {
        const path = (req.originalUrl || req.url || '').split('?')[0];
        const file = ROUTES[path];
        if (!file) return next();
        try {
          const { default: fn } = await server.ssrLoadModule(file); // picks up edits without a restart
          const hasBody = !['GET', 'HEAD'].includes(req.method);
          const request = new Request(`http://${req.headers.host}${req.originalUrl}`, {
            method: req.method,
            headers: Object.entries(req.headers).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])),
            body: hasBody ? Readable.toWeb(req) : undefined,
            duplex: 'half',
          });
          const response = await fn.fetch(request);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          server.config.logger.error(`[local-api] ${path}: ${err.stack || err}`);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Local function crashed (see terminal).' }));
        }
      });
    },
  };
}
