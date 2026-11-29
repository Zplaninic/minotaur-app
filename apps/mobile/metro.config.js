const http = require("node:http");
const { getDefaultConfig } = require("expo/metro-config");

// The backend the dev server forwards /api requests to.
const API_TARGET = new URL(process.env.DEV_API_PROXY_TARGET ?? "http://127.0.0.1:3000");
const API_PREFIX = "/api";

// The browser build runs on the dev server's origin, and the backend sends no
// CORS headers. So `pnpm dev:web` points the app at /api on this server, and
// this forwards those requests to the backend. Phones and simulators call the
// backend directly and never come through here.
//
// The dev server listens on the whole network so phones can load the app, but
// the backend listens on this computer only. Forwarding is therefore limited
// to requests from this computer, or the proxy would open the backend to the
// network.
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

const proxyApi = (req, res, next) => {
  if (req.url !== API_PREFIX && !req.url?.startsWith(`${API_PREFIX}/`)) {
    next();
    return;
  }
  if (!LOOPBACK.has(req.socket.remoteAddress ?? "")) {
    res.statusCode = 403;
    res.end();
    return;
  }
  // The mobile app logs in with a bearer token. The web app's session cookie
  // is for the same host, so the browser sends it here too; it is left out so
  // the two apps keep separate logins.
  const { cookie: _cookie, ...headers } = req.headers;
  const upstream = http.request(
    {
      hostname: API_TARGET.hostname,
      port: API_TARGET.port,
      path: req.url.slice(API_PREFIX.length) || "/",
      method: req.method,
      headers: { ...headers, host: API_TARGET.host },
    },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    },
  );
  upstream.on("error", () => {
    res.statusCode = 502;
    res.end();
  });
  req.pipe(upstream);
};

const config = getDefaultConfig(__dirname);

config.server = {
  ...config.server,
  enhanceMiddleware: (middleware) => (req, res, next) => proxyApi(req, res, () => middleware(req, res, next)),
};

module.exports = config;
