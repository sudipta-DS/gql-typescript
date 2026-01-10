import express from "express";
import type { Express } from "express";
import MonitorServer from "./server/server.ts";

async function initializeServer() {
  const app: Express = express();
  const httpServer = new MonitorServer(app);
  await httpServer.start();
}

initializeServer();
