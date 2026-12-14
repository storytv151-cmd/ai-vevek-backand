import http from "http";
import { Request, Response } from "express";

// /v1/generations/* is served by message_server. The request is passed on as a raw stream (so multipart
// photo uploads go through untouched) and the answer comes back as it is, status and headers included.
// Mounted before the body parsers: they must not consume the stream.
export const generationProxy = (req: Request, res: Response) => {
  console.log("API HIT -------------->", req.method, `/v1/generations${req.url.split("?")[0]}`, "(proxied to message server)");

  const headers: http.OutgoingHttpHeaders = {};
  for (const name of ["authorization", "content-type", "content-length", "accept", "user-agent"]) {
    if (req.headers[name]) headers[name] = req.headers[name];
  }

  const proxyReq = http.request(
    {
      hostname: "localhost",
      port: process.env.MESSAGE_PORT_1,
      path: `/v1/generations${req.url}`,
      method: req.method,
      headers,
      timeout: 120000,
    },
    (proxyRes) => {
      res.status(proxyRes.statusCode || 502);
      for (const name of ["content-type", "content-length", "retry-after", "cache-control"]) {
        if (proxyRes.headers[name]) res.setHeader(name, proxyRes.headers[name] as string);
      }
      proxyRes.pipe(res);
    }
  );

  const fail = (code: string, message: string, status: number) => {
    if (res.headersSent) return res.end();
    res.status(status).json({ status: "error", error: { code, message } });
  };
  proxyReq.on("timeout", () => proxyReq.destroy(new Error("timeout")));
  proxyReq.on("error", (err) => {
    console.error("Generation proxy error:", err.message);
    fail("SERVICE_UNAVAILABLE", "The service is unavailable right now. Please try again.", 503);
  });
  // The client went away mid-upload: stop sending to the message server.
  req.on("aborted", () => proxyReq.destroy());

  req.pipe(proxyReq);
};
