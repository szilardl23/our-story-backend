import express from "express";
import path from "path";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";

import { Server } from "socket.io";

import { initDB } from "./config/db.js";
import { createNpcAgent } from "./services/npcAgent.js";
import { getMemory, saveMessage } from "./services/memory.js";
import authMiddleware from "./middleware/authMiddleware.js";
import setupSocket from "./socket/socket.js";

import createAuthRoutes from "./routes/authRoutes.js";
import createNpcRoutes from "./routes/npcRoutes.js";
import createCharacterRoutes from "./routes/characterRoutes.js";
import createCampaignRoutes from "./routes/campaignRoutes.js";
import createSessionRoutes from "./routes/sessionRouter.js";
import createHomebrewRoutes from "./routes/homebrewRoutes.js";
import { createDmAssistantRoutes } from "./routes/dmAssistantRoutes.js";

dotenv.config();

const app = express();

const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:3000";

app.use(
  cors({
    origin: clientOrigin,
    credentials: true,
  }),
);

app.use(express.json());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: clientOrigin,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

setupSocket(io);

let db;

initDB().then((database) => {
  db = database;

  const authRoutes = createAuthRoutes({
    db,
    authMiddleware,
  });

  const npcRoutes = createNpcRoutes({
    createNpcAgent,
    getMemory,
    saveMessage,
  });

  const characterRoutes = createCharacterRoutes({
    db,
    authMiddleware,
  });

  const campaignRoutes = createCampaignRoutes({
    db,
    authMiddleware,
  });

  const sessionRoutes = createSessionRoutes({
    db,
    authMiddleware,
    io,
  });

  const homebrewRoutes = createHomebrewRoutes({
    db,
    authMiddleware,
  });

  const dmAssistantRoutes = createDmAssistantRoutes({
    db,
    authMiddleware,
  });

  app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

  app.use("/api", authRoutes);
  app.use("/api", npcRoutes);
  app.use("/api", characterRoutes);
  app.use("/api", campaignRoutes);
  app.use("/api", sessionRoutes);
  app.use("/api", homebrewRoutes);
  app.use("/api", dmAssistantRoutes);

  server.listen(process.env.PORT, () => {
    console.log(`Server is running on port ${process.env.PORT}`);
  });
});
