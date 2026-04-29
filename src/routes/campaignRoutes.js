import express from "express";

import crypto from "crypto";

const createCampaignRoutes = ({ db, authMiddleware }) => {
  const router = express.Router();

  router.post("/campaign", authMiddleware, async (req, res) => {
    try {
      const { name, overview } = req.body;
      const userId = req.user.id;

      if (!name) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      const inviteToken = crypto.randomUUID();

      const result = await db.run(
        `INSERT INTO campaigns (name, overview, invite_token, created_by)
       VALUES (?, ?, ?, ?)`,
        [name, overview || "", inviteToken, userId],
      );

      res.json({
        id: result.lastID,
        name,
        overview,
        inviteToken,
        createdBy: userId,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to create campaign" });
    }
  });

  router.put("/campaign/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { name, overview } = req.body;
      const userId = req.user.id;

      const campaign = await db.get("SELECT * FROM campaigns WHERE id = ?", [
        id,
      ]);

      if (!campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }

      if (campaign.created_by !== userId) {
        return res.status(403).json({ error: "Unathorized" });
      }

      await db.run(
        `UPDATE campaigns
        SET name = ?,
        overview = ?
        WHERE id = ?`,
        [name, overview, id],
      );

      res.json({ message: "Campaign updated successfully" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update campaign" });
    }
  });

  router.get("/campaign/:id", authMiddleware, async (req, res) => {
    try {
      const campaign = await db.get(`SELECT * FROM campaigns WHERE id = ?`, [
        req.params.id,
      ]);

      if (!campaign) {
        return res.status(404).json({ error: "Not found" });
      }

      const sessions = await db.all(
        `SELECT * FROM sessions WHERE campaign_id = ?`,
        [req.params.id],
      );

      const party = await db.all(
        `
      SELECT
        c.id as character_id,
        c.name as character_name,
        u.username,
        c.user_id
      FROM campaign_characters cc
      JOIN characters c ON cc.character_id = c.id
      JOIN users u ON c.user_id = u.id
      WHERE cc.campaign_id = ?`,
        [req.params.id],
      );

      const partyWithFlag = party.map((p) => ({
        ...p,
        isCurrentUser: p.user_id === req.user.id,
      }));

      res.json({
        ...campaign,
        sessions,
        party: partyWithFlag,
        isOwner: campaign.created_by === req.user.id,
      });
    } catch (err) {
      res.status(500).json({ error: "Failed to load campaign" });
    }
  });

  router.post("/join-campaign", authMiddleware, async (req, res) => {
    try {
      const { token, characterId } = req.body;
      const userId = req.user.id;

      if (!token || !characterId) {
        return res.status(400).json({ error: "Missing data" });
      }

      const campaign = await db.get(
        "SELECT * FROM campaigns WHERE invite_token = ?",
        [token],
      );

      if (!campaign) {
        return res.status(404).json({ error: "Invalid invite token" });
      }

      const character = await db.get("SELECT * FROM characters WHERE id = ?", [
        characterId,
      ]);

      if (!character || character.user_id !== userId) {
        return res.status(403).json({ error: "Invalid character" });
      }

      await db.run(
        `INSERT OR IGNORE INTO campaign_characters (campaign_id, character_id)
        VALUES (?, ?)`,
        [campaign.id, characterId],
      );

      res.json({ message: "Joined campaign", campaignId: campaign.id });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to join Party" });
    }
  });

  router.get("/my-campaigns", authMiddleware, async (req, res) => {
    try {
      const campaigns = await db.all(
        `SELECT * FROM campaigns WHERE created_by = ?`,
        [req.user.id],
      );

      res.json(campaigns);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch campaigns" });
    }
  });

  router.get("/joined-campaigns", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;

      const campaigns = await db.all(
        `
        SELECT DISTINCT c.*
        FROM campaigns c
        WHERE c.id IN (
          SELECT cc.campaign_id
          FROM campaign_characters cc
          JOIN characters ch ON ch.id = cc.character_id
          WHERE ch.user_id = ?
        )
        AND c.created_by != ?
        `,
        [userId, userId],
      );

      res.json(campaigns);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch joined campaigns" });
    }
  });

  router.delete(
    "/campaign/:campaignId/character/:characterId",
    authMiddleware,
    async (req, res) => {
      try {
        const { campaignId, characterId } = req.params;
        const userId = req.user.id;

        const campaign = await db.get("SELECT * FROM campaigns WHERE id = ?", [
          campaignId,
        ]);

        if (!campaign) {
          return res.status(404).json({ error: "Campaign not found" });
        }

        if (campaign.created_by !== userId) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        await db.run(
          `DELETE FROM campaign_characters
          WHERE campaign_id = ? AND character_id =?`,
          [campaignId, characterId],
        );

        res.json({ message: "Player removed from campaign" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to remove player" });
      }
    },
  );

  router.delete(
    "/campaign/:campaignId/leave",
    authMiddleware,
    async (req, res) => {
      try {
        const { campaignId } = req.params;
        const userId = req.user.id;

        const result = await db.run(
          `
          DELETE FROM campaign_characters
          WHERE campaign_id = ?
          AND character_id IN (
            SELECT id FROM characters WHERE user_id = ?
          )`,
          [campaignId, userId],
        );

        if (result.changes === 0) {
          return res
            .status(400)
            .json({ error: "You are not in this campaign" });
        }

        res.json({ message: "You left the campaign" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to leave campaign" });
      }
    },
  );

  return router;
};

export default createCampaignRoutes;
