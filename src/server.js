import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import { initDB } from "./config/db.js";
import { createNpcAgent } from "./services/npcAgent.js";
import { getMemory, saveMessage } from "./services/memory.js";
import authMiddleware from "./middleware/authMiddleware.js";

import createAuthRoutes from "./routes/authRoutes.js";
import createNpcRoutes from "./routes/npcRoutes.js";
import createCharacterRoutes from "./routes/characterRoutes.js";
import createCampaignRoutes from "./routes/campaignRoutes.js";
import createSessionRoutes from "./routes/sessionRouter.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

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
  });

  app.use("/api", authRoutes);
  app.use("/api", npcRoutes);
  app.use("/api", characterRoutes);
  app.use("/api", campaignRoutes);
  app.use("/api", sessionRoutes);

  app.listen(process.env.PORT, () => {
    console.log(`Server running on port ${process.env.PORT}`);
  });
});
