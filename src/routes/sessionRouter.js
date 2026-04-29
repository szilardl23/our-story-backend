import express from "express";

const createSessionRoutes = ({ db, authMiddleware }) => {
  const router = express.Router();

  router.post("/session", authMiddleware, async (req, res) => {
    try {
      const { campaignId, name } = req.body;
      const userId = req.user.id;

      if (!campaignId || !name) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      const campaign = await db.get("SELECT * FROM campaigns WHERE id = ?", [
        campaignId,
      ]);

      if (!campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }

      if (campaign.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      const result = await db.run(
        `INSERT INTO sessions (campaign_id, name)
           VALUES (?, ?)`,
        [campaignId, name],
      );

      res.json({
        id: result.lastID,
        campaignId,
        name,
        isActive: 0,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to create session" });
    }
  });

  router.get("/sessions/:campaignId", authMiddleware, async (req, res) => {
    try {
      const sessions = await db.all(
        `SELECT * FROM sessions WHERE campaign_id = ? ORDER BY created_at DESC`,
        [req.params.campaignId],
      );

      res.json(sessions);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch sessions" });
    }
  });

  router.get("/session/:id", authMiddleware, async (req, res) => {
    try {
      const session = await db.get(`SELECT * FROM sessions WHERE id = ?`, [
        req.params.id,
      ]);

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      res.json(session);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  router.put("/session/:id/toggle", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;

      const session = await db.get(`SELECT * FROM sessions WHERE id = ?`, [id]);

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      const newState = session.is_active === 1 ? 0 : 1;

      await db.run(`UPDATE sessions SET is_active = ? WHERE id = ?`, [
        newState,
        id,
      ]);

      res.json({ is_active: newState });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update session" });
    }
  });

  router.delete("/session/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const session = await db.get("SELECT * FROM sessions WHERE id = ?", [id]);

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      const campaign = await db.get("SELECT * FROM campaigns WHERE id = ?", [
        session.campaign_id,
      ]);

      if (!campaign || campaign.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run("DELETE FROM sessions WHERE id = ?", [id]);

      res.json({ success: true, deletedId: id });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete session" });
    }
  });

  router.post(
    "/session/:sessionId/summary",
    authMiddleware,
    async (req, res) => {
      try {
        const { sessionId } = req.params;
        const { content } = req.body;

        if (!content) {
          return res.status(400).json({ error: "Content is required" });
        }

        const result = await db.run(
          `INSERT INTO summaries (session_id, content)
        VALUES (?, ?)`,
          [sessionId, content],
        );

        const summary = await db.get(`SELECT * FROM summaries WHERE id = ?`, [
          result.lastID,
        ]);

        res.json(summary);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to create summary" });
      }
    },
  );

  router.get(
    "/session/:sessionId/summaries",
    authMiddleware,
    async (req, res) => {
      try {
        const { sessionId } = req.params;

        const summaries = await db.all(
          `SELECT * FROM summaries
          WHERE session_id = ?
          ORDER BY created_at ASC`,
          [sessionId],
        );

        res.json(summaries);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch summaries" });
      }
    },
  );

  router.put("/summary/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { content } = req.body;

      await db.run(
        `UPDATE summaries
        SET content = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [content, id],
      );

      res.json({ succes: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update summary" });
    }
  });

  router.delete("/summary/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;

      await db.run(`DELETE FROM summaries WHERE id = ?`, [id]);

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete summary" });
    }
  });

  return router;
};

export default createSessionRoutes;
