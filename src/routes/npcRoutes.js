import express from "express";

import OpenAI from "openai";

const createNpcRoutes = ({ createNpcAgent, getMemory, saveMessage }) => {
  const router = express.Router();

  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const npcAgent = createNpcAgent(openai);

  router.post("/npc-chat", async (req, res) => {
    try {
      const { message, sessionId = "default", characterId } = req.body;

      const history = getMemory(sessionId);

      const reply = await npcAgent({
        userMessage: message,
        history,
        sessionId,
        characterId,
      });

      saveMessage(sessionId, { role: "user", content: message });
      saveMessage(sessionId, { role: "assistant", content: reply });

      res.json({ reply });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: err.message || "Unknown error" });
    }
  });

  return router;
};

export default createNpcRoutes;
