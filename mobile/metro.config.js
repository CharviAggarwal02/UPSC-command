const path = require("node:path");
const http = require("node:http");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders.push(path.resolve(__dirname, "../shared"));

const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const serveMetro = enhanceMiddleware ? enhanceMiddleware(middleware, server) : middleware;
  return (request, response, next) => {
    if (!/^\/api(?:\/|\?|$)/.test(request.url ?? "")) return serveMetro(request, response, next);

    const apiRequest = http.request({
      hostname: "127.0.0.1",
      port: 4002,
      path: request.url,
      method: request.method,
      headers: { ...request.headers, host: "127.0.0.1:4002" },
      timeout: 15000,
    }, (apiResponse) => {
      response.writeHead(apiResponse.statusCode ?? 502, apiResponse.headers);
      apiResponse.pipe(response);
    });

    apiRequest.on("timeout", () => apiRequest.destroy());
    apiRequest.on("error", () => {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      response.writeHead(502, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Expo can reach this computer, but the local API on port 4002 is unavailable." }));
    });
    response.on("close", () => { if (!response.writableEnded) apiRequest.destroy(); });
    request.pipe(apiRequest);
  };
};

module.exports = config;
