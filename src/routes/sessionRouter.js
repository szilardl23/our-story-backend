import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";

const createSessionRoutes = ({ db, authMiddleware, io }) => {
  const router = express.Router();

  const mapsDir = path.join(process.cwd(), "uploads", "maps");

  if (!fs.existsSync(mapsDir)) {
    fs.mkdirSync(mapsDir, { recursive: true });
  }

  const mapStorage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, mapsDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `session-${req.params.id}-s${Date.now()}${ext}`);
    },
  });

  const uploadMap = multer({ storage: mapStorage });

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
        `
        INSERT INTO sessions (campaign_id, name)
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

  router.put("/session/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { name } = req.body;
      const userId = req.user.id;

      if (!name) {
        return res.status(400).json({ error: "Session name is required" });
      }

      const session = await db.get(
        `
        SELECT
          s.*,
          c.created_by
        FROM sessions s
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE s.id = ?`,
        [id],
      );

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      if (session.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        UPDATE sessions
        SET name = ?
        WHERE id = ?`,
        [name, id],
      );

      res.json({
        id: id,
        campaignId: session.campaign_id,
        name,
        isActive: session.is_active,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update session" });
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
      const userId = req.user.id;

      const session = await db.get(
        `
        SELECT
          s.*,
          c.created_by
        FROM sessions s
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE s.id = ?`,
        [req.params.id],
      );

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      const party = await db.all(
        `
        SELECT
          c.id AS character_id,
          c.name AS character_name,
          c.character_class,
          c.lvl,
          c.hp,
          u.id AS user_id,
          u.username
        FROM campaign_characters cc
        JOIN characters c ON cc.character_id = c.id
        JOIN users u ON c.user_id = u.id
        WHERE cc.campaign_id = ?`,
        [session.campaign_id],
      );

      res.json({
        ...session,
        isOwner: session.created_by === userId,
        currentUserId: userId,
        party: party.map((p) => ({
          ...p,
          isCurrentUser: p.user_id === userId,
        })),
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  router.put("/session/:id/toggle", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const session = await db.get(
        `
        SELECT 
          s.*,
          c.created_by
        FROM sessions s
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE s.id = ?`,
        [id],
      );

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      if (session.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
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
        const userId = req.user.id;

        if (!content) {
          return res.status(400).json({ error: "Content is required" });
        }

        const session = await db.get(
          `
          SELECT
            s.*,
            c.created_by
          FROM sessions s
          JOIN campaigns c ON s.campaign_id = c.id
          WHERE s.id = ?`,
          [sessionId],
        );

        if (!session) {
          return res.status(404).json({ error: "Session not found " });
        }

        if (session.created_by !== userId) {
          return res.status(403).json({ error: "Not allowed" });
        }

        const summaryResult = await db.run(
          `
          INSERT INTO summaries (session_id, content)
          VALUES (?, ?)`,
          [sessionId, content],
        );

        const timelineResult = await db.run(
          `
          INSERT INTO session_timeline (session_id, type, ref_id)
          VALUES (?, ?, ?)`,
          [sessionId, "summary", summaryResult.lastID],
        );

        const summary = await db.get(
          `
          SELECT
            st.id AS timeline_id,
            st.type,
            st.created_at AS timeline_created_at,
            s.id AS summary_id,
            s.content,
            s.created_at,
            s.updated_at
          FROM session_timeline st
          JOIN summaries s ON st.ref_id = s.id
          WHERE st.id = ?`,
          [timelineResult.lastID],
        );

        io.to(`session-${sessionId}`).emit("summary-created", {
          type: "summary",
          id: summary.summary_id,
          timelineId: summary.timeline_id,
          content: summary.content,
          createdAt: summary.timeline_created_at,
          isNew: false,
          hasChanges: false,
        });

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
          `
          SELECT * FROM summaries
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
      const userId = req.user.id;

      const summary = await db.get(
        `
        SELECT
          sm.*,
          c.created_by
        FROM summaries sm
        JOIN sessions s ON sm.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE sm.id = ?`,
        [id],
      );

      if (!summary) {
        return res.json({ error: " Summary not found" });
      }

      if (summary.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        UPDATE summaries
        SET content = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [content, id],
      );

      io.to(`session-${summary.session_id}`).emit("summary-updated", {
        id: Number(id),
        content,
      });

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update summary" });
    }
  });

  router.delete("/summary/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const summary = await db.get(
        `
        SELECT
          sm.*,
          c.created_by
        FROM summaries sm
        JOIN sessions s ON sm.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE sm.id = ?`,
        [id],
      );

      if (!summary) {
        return res.status(404).json({ error: "Summary not found" });
      }

      if (summary.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        DELETE FROM session_timeline
        WHERE type = 'summary' AND ref_id = ?`,
        [id],
      );

      await db.run(`DELETE FROM summaries WHERE id = ?`, [id]);

      io.to(`session-${summary.session_id}`).emit("summary-deleted", {
        id: id,
      });

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete summary" });
    }
  });

  router.post(
    "/session/:sessionId/encounter",
    authMiddleware,
    async (req, res) => {
      try {
        const { sessionId } = req.params;
        const { title, participants = [] } = req.body;
        const userId = req.user.id;

        if (!title?.trim()) {
          return res.status(400).json({ error: "Title is required" });
        }

        const session = await db.get(
          `
          SELECT
            s.*,
            c.created_by
          FROM sessions s
          JOIN campaigns c ON s.campaign_id = c.id
          WHERE s.id = ?`,
          [sessionId],
        );

        if (!session) {
          return res.status(404).json({ error: "Session not found" });
        }

        if (Number(session.created_by) !== Number(userId)) {
          return res.status(403).json({ error: "Not allowed" });
        }

        const encounterResult = await db.run(
          `
          INSERT INTO encounters (session_id, title)
          VALUES (?, ?)`,
          [sessionId, title],
        );

        const encounterId = encounterResult.lastID;

        for (const p of participants) {
          await db.run(
            `
            INSERT INTO encounter_participants (encounter_id, type, ref_id, name, initiative)
            VALUES (?, ?, ?, ?, ?)`,
            [encounterId, p.type, p.refId, p.name, p.initiative],
          );
        }

        const timelineResult = await db.run(
          `
          INSERT INTO session_timeline (session_id, type, ref_id)
          VALUES (?, ?, ?)`,
          [sessionId, "encounter", encounterId],
        );

        const encounter = await db.get(
          `
          SELECT
            st.id AS timeline_id,
            st.created_at AS timeline_created_at,
            e.id AS encounter_id,
            e.title
          FROM session_timeline st
          JOIN encounters e ON st.ref_id = e.id
          WHERE st.id = ?
        `,
          [timelineResult.lastID],
        );

        const encounterPayload = {
          type: "encounter",
          id: Number(encounter.encounter_id),
          timelineId: Number(encounter.timeline_id),
          title: encounter.title,
          createdAt: encounter.timeline_created_at,
          participants,
        };

        io.to(`session-${sessionId}`).emit(
          "encounter-created",
          encounterPayload,
        );

        res.json(encounterPayload);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to create encounter" });
      }
    },
  );

  router.put("/encounter/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { title, participants = [] } = req.body;
      const userId = req.user.id;

      if (!title.trim()) {
        return res.status(400).json({ error: "Title is required" });
      }

      const encounter = await db.get(
        `
        SELECT
          e.*,
          c.created_by,
          st.id AS timeline_id,
          st.created_at AS timeline_created_at
        FROM encounters e
        JOIN sessions s ON e.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        LEFT JOIN session_timeline st
          ON st.type = 'encounter' AND st.ref_id = e.id
        WHERE e.id = ?`,
        [id],
      );

      if (!encounter) {
        return res.status(404).json({ error: "Encounter not found" });
      }

      if (encounter.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        UPDATE encounters
        SET title = ?
        WHERE id = ?`,
        [title, id],
      );

      await db.run(
        `
        DELETE FROM encounter_participants
        WHERE encounter_id = ?`,
        [id],
      );

      for (const p of participants) {
        await db.run(
          `
          INSERT INTO encounter_participants
          (encounter_id, type, ref_id, name, initiative)
          VALUES (?, ?, ?, ?, ?)`,
          [id, p.type, p.refId, p.name, p.initiative],
        );
      }

      const encounterPayload = {
        type: "encounter",
        id,
        timelineId: encounter.timeline_id,
        title,
        createdAt: encounter.timeline_created_at,
        participants,
      };

      io.to(`session-${encounter.session_id}`).emit(
        "encounter-updated",
        encounterPayload,
      );

      res.json(encounterPayload);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update encounter" });
    }
  });

  router.delete("/encounter/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const encounter = await db.get(
        `
        SELECT
          e.*,
          c.created_by
        FROM encounters e
        JOIN sessions s ON e.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE e.id = ?`,
        [id],
      );

      if (!encounter) {
        return res.status(404).json({ error: "Encounter not found" });
      }

      if (encounter.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        DELETE FROM session_timeline
        WHERE type = 'encounter' AND ref_id = ?`,
        [id],
      );

      await db.run(`DELETE FROM encounters WHERE id = ?`, [id]);

      io.to(`session-${encounter.session_id}`).emit("encounter-deleted", {
        id: id,
      });

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete encounter" });
    }
  });

  router.get(
    "/session/:sessionId/timeline",
    authMiddleware,
    async (req, res) => {
      try {
        const { sessionId } = req.params;

        const items = await db.all(
          `
          SELECT
            st.id AS timeline_id,
            st.type,
            st.created_at AS timeline_created_at,
            
            s.id AS summary_id,
            s.content AS summary_content,

            e.id AS encounter_id,
            e.title AS encounter_title,

            ep.id AS participant_id,
            ep.type AS participant_type,
            ep.ref_id AS participant_ref_id,
            ep.name AS participant_name,
            ep.initiative AS participant_initiative

          FROM session_timeline st
          LEFT JOIN summaries s
            ON st.type = 'summary' AND st.ref_id = s.id
          LEFT JOIN encounters e
            ON st.type = 'encounter' AND st.ref_id = e.id
          LEFT JOIN encounter_participants ep
            ON e.id = ep.encounter_id

          WHERE st.session_id = ?
          ORDER BY st.created_at ASC, st.id ASC`,
          [sessionId],
        );

        res.json(items);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch session timeline" });
      }
    },
  );

  router.post("/session/:sessionId/token", authMiddleware, async (req, res) => {
    try {
      const { sessionId } = req.params;
      const {
        characterId = null,
        name,
        size,
        color,
        x = 8,
        y = 8,
        tokenType = "character",
        assignedCharacterId = null,
        mapId,
        campaignTokenId = null,
      } = req.body;
      const userId = req.user.id;

      const session = await db.get(
        `
        SELECT
          s.*,
          c.created_by
        FROM sessions s
        JOIN campaigns c on s.campaign_id = c.id
        WHERE s.id = ?`,
        [sessionId],
      );

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      if (!mapId) {
        return res.status(400).json({ error: "Map is required" });
      }

      const map = await db.get(
        `
        SELECT *
        FROM session_maps
        WHERE id = ?
        AND session_id = ?`,
        [mapId, sessionId],
      );

      if (!map) {
        return res.status(400).json({ error: "Invalid map" });
      }

      const isOwner = session.created_by === userId;

      let isOwnCharacter = false;

      if (characterId) {
        const character = await db.get(
          `SELECT * FROM characters WHERE id = ? AND user_id = ?`,
          [characterId, userId],
        );

        isOwnCharacter = !!character;
      }

      if (tokenType === "monster" && !isOwner) {
        return res.status(403).json({ error: "Not allowed" });
      }

      if (tokenType === "character" && !isOwner && !isOwnCharacter) {
        return res.status(403).json({ error: "Not allowed" });
      }

      if (tokenType === "character") {
        const existingToken = await db.get(
          `
          SELECT *
          FROM session_map_tokens
          WHERE session_id = ? AND map_id = ? AND character_id = ? AND token_type = 'character'`,
          [sessionId, mapId, characterId],
        );

        if (existingToken) {
          await db.run(
            `
            UPDATE session_map_tokens
            SET size = ?, color = ?, x = ?, y = ?, campaign_token_id, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?`,
            [size, color, x, y, campaignTokenId, existingToken.id],
          );

          const updatedToken = await db.get(
            `
            SELECT
              smt.*
              ct.frame AS campaign_token_frame,
              ct.image_url AS campaign_token_image_url
            FROM session_map_tokens smt
            LEFT JOIN campaign_tokens ct
              ON smt.campaign_token_id = ct.id
            WHERE smt.id = ?`,
            [existingToken.id],
          );

          io.to(`session-${sessionId}`).emit("map-token-updated", updatedToken);

          return res.json(updatedToken);
        }
      }

      let ownerUserId = null;

      if (tokenType === "summon") {
        if (assignedCharacterId) {
          const assignedCharacter = await db.get(
            `
            SELECT ch.*
            FROM campaign_characters cc
            JOIN characters ch ON cc.character_id = ch.id
            WHERE cc.campaign_id = ?
            AND ch.id = ?`,
            [session.campaign_id, assignedCharacterId],
          );

          if (!assignedCharacter) {
            return res
              .status(400)
              .json({ error: "Invalid assigned character" });
          }

          ownerUserId = assignedCharacter.user_id;
        } else {
          ownerUserId = userId;
        }
      }

      const result = await db.run(
        `
        INSERT INTO session_map_tokens
        (session_id, map_id, character_id, name, size, color, x, y, token_type, owner_user_id, campaign_token_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sessionId,
          mapId,
          characterId,
          name,
          size,
          color,
          x,
          y,
          tokenType,
          ownerUserId,
          campaignTokenId,
        ],
      );

      const token = await db.get(
        `SELECT
          smt.*,
          ct.frame AS campaign_token_frame,
          ct.image_url AS campaign_token_image_url
        FROM session_map_tokens smt
        LEFT JOIN campaign_tokens ct
          ON smt.campaign_token_id = ct.id
        WHERE smt.id = ?`,
        [result.lastID],
      );

      io.to(`session-${sessionId}`).emit("map-token-created", token);

      res.json(token);
    } catch (err) {
      console.error(err);
      res
        .status(500)
        .json({ error: "Failed to create or update existing token" });
    }
  });

  router.put("/token/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { name, size, color, assignedCharacterId = null } = req.body;
      const userId = req.user.id;

      const token = await db.get(
        `
        SELECT
          t.*,
          c.created_by,
          ch.user_id AS character_user_id
        FROM session_map_tokens t
        JOIN sessions s ON t.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        LEFT JOIN characters ch ON t.character_id = ch.id
        WHERE t.id = ?`,
        [id],
      );

      if (!token) {
        return res.status(404).json({ error: "Token not found" });
      }

      const isOwner = token.created_by === userId;

      const isOwnSummon =
        token.token_type === "summon" && token.owner_user_id === userId;

      const isOwnCharacter =
        token.token_type === "character" && token.character_user_id === userId;

      if (token.token_type === "monster" && !isOwner) {
        return res.status(403).json({ error: "Not allowed" });
      }

      if (!isOwner && !isOwnSummon && !isOwnCharacter) {
        return res.status(403).json({ error: "Not allowed" });
      }

      let ownerUserId = token.owner_user_id;

      if (token.token_type === "summon") {
        if (assignedCharacterId) {
          const assignedCharacter = await db.get(
            `
            SELECT ch.*
            FROM campaign_characters cc
            JOIN characters ch ON cc.character_id = ch.id
            JOIN sessions s ON cc.campaign_id = s.campaign_id
            WHERE s.id = ?
            AND ch.id = ?`,
            [token.session_id, assignedCharacterId],
          );

          if (!assignedCharacter) {
            return res
              .status(400)
              .json({ error: "Invalid assigned character" });
          }

          ownerUserId = assignedCharacter.user_id;
        } else {
          ownerUserId = token.created_by;
        }
      }

      await db.run(
        `
        UPDATE session_map_tokens
        SET name = ?, size = ?, color = ?, owner_user_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [name, size, color, ownerUserId, id],
      );

      const updatedToken = await db.get(
        `SELECT * FROM session_map_tokens WHERE id = ?`,
        [id],
      );

      io.to(`session-${token.session_id}`).emit(
        "map-token-updated",
        updatedToken,
      );

      res.json(updatedToken);
    } catch (err) {
      console.error(err);
    }
  });

  router.put("/token/:id/position", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { x, y } = req.body;
      const userId = req.user.id;

      const token = await db.get(
        `
        SELECT 
          t.*,
          c.created_by,
          ch.user_id AS character_user_id
        FROM session_map_tokens t
        JOIN sessions s ON t.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        LEFT JOIN characters ch ON t.character_id = ch.id
        WHERE t.id = ?`,
        [id],
      );

      if (!token) {
        return res.status(404).json({ error: "Token not found" });
      }

      const isOwner = token.created_by === userId;

      const isOwnSummon =
        token.token_type === "summon" && token.owner_user_id === userId;

      const isOwnToken =
        token.token_type === "character" && token.character_user_id === userId;

      if (!isOwner && !isOwnToken && !isOwnSummon) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        UPDATE session_map_tokens
        SET x = ?, y = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [x, y, id],
      );

      io.to(`session-${token.session_id}`).emit("map-token-moved", {
        id,
        mapId: token.map_id,
        x,
        y,
      });

      res.json({ success: true, id: id, x, y });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update token position" });
    }
  });

  router.put("/token/:id/visibility", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { hidden } = req.body;
      const userId = req.user.id;

      const token = await db.get(
        `
        SELECT
          t.*,
          c.created_by,
          ch.user_id AS character_user_id
        FROM session_map_tokens t
        JOIN sessions s ON t.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        LEFT JOIN characters ch ON t.character_id = ch.id
        WHERE t.id = ?`,
        [id],
      );

      if (!token) {
        return res.status(404).json({ error: "Token not found" });
      }

      const isOwner = token.created_by === userId;

      const isOwnCharacter =
        token.token_type === "character" && token.character_user_id === userId;

      const isOwnSummon =
        token.token_type === "summon" && token.owner_user_id === userId;

      if (!isOwner && !isOwnCharacter && !isOwnSummon) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        UPDATE session_map_tokens
        SET hidden_by_user_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [hidden ? userId : null, id],
      );

      const updatedToken = await db.get(
        `
        SELECT 
          smt.*,
          ct.frame AS campaign_token_frame,
          ct.image_url AS campaign_token_image_url
        FROM session_map_tokens smt
        LEFT JOIN campaign_tokens ct
          ON smt.campaign_token_id = ct.id
        WHERE smt.id = ?`,
        [id],
      );

      io.to(`session-${token.session_id}`).emit(
        "map-token-updated",
        updatedToken,
      );

      res.json(updatedToken);
    } catch (err) {
      console.error(err);
    }
  });

  router.get(
    "/session/:sessionId/maps/:mapId/tokens",
    authMiddleware,
    async (req, res) => {
      try {
        const { sessionId, mapId } = req.params;

        const tokens = await db.all(
          `
          SELECT
            smt.*,
            ct.name AS campaign_token_name,
            ct.frame AS campaign_token_frame,
            ct.image_url AS campaign_token_image_url
          FROM session_map_tokens smt
          LEFT JOIN campaign_tokens ct ON smt.campaign_token_id = ct.id
          WHERE smt.session_id = ?
          AND smt.map_id = ?
          ORDER BY smt.created_at ASC`,
          [sessionId, mapId],
        );

        const tokensWithStatuses = await Promise.all(
          tokens.map(async (token) => {
            const statuses = await db.all(
              `
              SELECT
                condition_index AS conditionIndex,
                condition_name AS conditionName,
                condition_color AS conditionColor
              FROM token_statuses
              WHERE token_id = ?
              ORDER BY created_at ASC`,
              [token.id],
            );

            return {
              ...token,
              statuses,
            };
          }),
        );

        res.json(tokensWithStatuses);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch map tokens" });
      }
    },
  );

  router.delete("/token/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const token = await db.get(
        `
        SELECT
          t.*,
          c.created_by,
          ch.user_id AS character_user_id
        FROM session_map_tokens t
        JOIN sessions s ON t.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        LEFT JOIN characters ch ON t.character_id = ch.id
        WHERE t.id = ?`,
        [id],
      );

      if (!token) {
        return res.status(404).json({ error: "Token not found" });
      }

      const isOwner = token.created_by === userId;

      const isOwnToken =
        token.token_type === "character" && token.character_user_id === userId;

      const isOwnSummon =
        token.token_type === "summon" && token.owner_user_id === userId;

      if (!isOwner && !isOwnToken && !isOwnSummon) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(`DELETE FROM session_map_tokens WHERE id = ?`, [id]);

      io.to(`session-${token.session_id}`).emit("map-token-deleted", {
        id,
        mapId: token.map_id,
      });

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete token" });
    }
  });

  router.post(
    "/session/:id/maps",
    authMiddleware,
    uploadMap.single("map"),
    async (req, res) => {
      try {
        const { id } = req.params;
        const { title } = req.body;
        const userId = req.user.id;

        const session = await db.get(
          `
          SELECT 
            s.*,
            c.created_by
          FROM sessions s
          JOIN campaigns c ON s.campaign_id = c.id
          WHERE s.id = ?`,
          [id],
        );

        if (!session) {
          return res.status(404).json({ error: "Session not found" });
        }

        if (session.created_by !== userId) {
          return res.status(403).json({ error: "Not allowed" });
        }

        if (!title?.trim()) {
          return res.status(400).json({ error: "Map title is required" });
        }

        if (!req.file) {
          return res.status(400).json({ error: "No file uploaded" });
        }

        const mapImageUrl = `/uploads/maps/${req.file.filename}`;

        const result = await db.run(
          `
          INSERT INTO session_maps (session_id, title, map_image_url, explored_cells, explored_vision_paths)
          VALUES (?, ?, ?, ?, ?)`,
          [
            id,
            title.trim(),
            mapImageUrl,
            JSON.stringify([]),
            JSON.stringify([]),
          ],
        );

        const map = await db.get(`SELECT * FROM session_maps WHERE id = ?`, [
          result.lastID,
        ]);

        if (!session.active_map_id) {
          await db.run(`UPDATE sessions SET active_map_id = ? WHERE id = ?`, [
            map.id,
            id,
          ]);
        }

        io.to(`session-${id}`).emit("maps-updated");
        io.to(`session-${id}`).emit("active-map-updated", {
          activeMapId: session.active_map_id || map.id,
        });

        res.json(map);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to upload map" });
      }
    },
  );

  router.get("/session/:id/maps", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;

      const session = await db.get(`SELECT * FROM sessions WHERE id = ?`, [id]);

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      const maps = await db.all(
        `
        SELECT *
        FROM session_maps
        WHERE session_id = ?
        ORDER BY created_at ASC`,
        [id],
      );

      res.json({
        maps,
        activeMapId: session.active_map_id,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch maps" });
    }
  });

  router.put("/session/:id/active-map", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { mapId } = req.body;
      const userId = req.user.id;

      const session = await db.get(
        `
        SELECT
          s.*,
          c.created_by
        FROM sessions s
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE s.id = ?`,
        [id],
      );

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      const isOwner = session.created_by === userId;

      const isPartyMember = await db.get(
        `
        SELECT 1
        FROM campaign_characters cc
        JOIN characters ch ON cc.character_id = ch.id
        WHERE cc.campaign_id = ?
        AND ch.user_id = ?`,
        [session.campaign_id, userId],
      );

      if (!isOwner && !isPartyMember) {
        return res.status(403).json({ error: "Not allowed" });
      }

      const map = await db.get(
        `
        SELECT *
        FROM session_maps
        WHERE id = ?
        AND session_id = ?`,
        [mapId, id],
      );

      if (!map) {
        return res.status(404).json({ error: "Map not found" });
      }

      await db.run(`UPDATE sessions SET active_map_id = ? WHERE id = ?`, [
        mapId,
        id,
      ]);

      io.to(`session-${id}`).emit("active-map-updated", {
        activeMapId: mapId,
      });

      res.json({ success: true, activeMapId: mapId });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to select map" });
    }
  });

  router.delete(
    "/session/:sessionId/maps/:mapId",
    authMiddleware,
    async (req, res) => {
      try {
        const { sessionId, mapId } = req.params;
        const userId = req.user.id;

        const session = await db.get(
          `
        SELECT
          s.*,
          c.created_by
        FROM sessions s
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE s.id = ?`,
          [sessionId],
        );

        if (!session) {
          return res.status(404).json({ error: "Session not found" });
        }

        if (session.created_by !== userId) {
          return res.status(403).json({ error: "Not allowed" });
        }

        const map = await db.get(
          `
          SELECT *
          FROM session_maps
          WHERE id = ?
          AND session_id = ?`,
          [mapId, sessionId],
        );

        if (!map) {
          return res.status(404).json({ error: "Map not found" });
        }

        const relativePath = map.map_image_url.replace(/^\/uploads\//, "");
        const filePath = path.join(process.cwd(), "uploads", relativePath);

        if (fs.existsSync(filePath)) {
          fs.unlink(filePath, (err) => {
            if (err) console.error("File delete error:", error);
          });
        }

        await db.run(`DELETE FROM session_maps WHERE id = ?`, [mapId]);

        let nextActiveMapId = session.active_map_id;

        if (session.active_map_id === mapId) {
          const nextMap = await db.get(
            `
            SELECT *
            FROM session_maps
            WHERE session_id = ?
            ORDER BY created_at ASC
            LIMIT 1`,
            [sessionId],
          );

          nextActiveMapId = nextMap?.id || null;

          await db.run(`UPDATE sessions SET active_map_id = ? WHERE id = ?`, [
            nextActiveMapId,
            sessionId,
          ]);
        }

        io.to(`session-${sessionId}`).emit("maps-updated");
        io.to(`session-${sessionId}`).emit("active-map-updated", {
          activeMapId: nextActiveMapId,
        });

        res.json({ success: true, activeMapId: nextActiveMapId });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to delete map" });
      }
    },
  );

  router.put(
    "/session/:sessionId/maps/:mapId/fog",
    authMiddleware,
    async (req, res) => {
      try {
        const { sessionId, mapId } = req.params;
        const {
          exploredCells = [],
          exploredVisionSnapshots = [],
          reset = false,
        } = req.body;
        const userId = req.user.id;

        const session = await db.get(
          `
          SELECT
            s.*,
            c.created_by
          FROM sessions s
          JOIN campaigns c ON s.campaign_id = c.id
          WHERE s.id = ?`,
          [sessionId],
        );

        if (!session) {
          return res.status(404).json({ error: "Session not found" });
        }

        const isOwner = session.created_by === userId;

        const isPartyMember = await db.get(
          `
          SELECT 1
          FROM campaign_characters cc
          JOIN characters ch ON cc.character_id = ch.id
          WHERE cc.campaign_id = ?
          AND ch.user_id = ?`,
          [session.campaign_id, userId],
        );

        if (!isOwner && !isPartyMember) {
          return res.status(403).json({ error: "Not allowed" });
        }

        const map = await db.get(
          `
          SELECT *
          FROM session_maps
          WHERE id = ?
          AND session_id = ?`,
          [mapId, sessionId],
        );

        if (!map) {
          return res.status(404).json({ error: "Map not found" });
        }

        await db.run(
          `
          UPDATE session_maps
          SET 
            explored_cells = ?,
            explored_vision_snapshots = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
          AND session_id = ?`,
          [
            JSON.stringify(exploredCells),
            JSON.stringify(exploredVisionSnapshots),
            mapId,
            sessionId,
          ],
        );

        io.to(`session-${sessionId}`).emit("fog-updated", {
          mapId: Number(mapId),
          exploredCells,
          exploredVisionSnapshots,
          reset,
        });

        res.json({ success: true, exploredCells, exploredVisionSnapshots });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to save map fog" });
      }
    },
  );

  router.put("/session/:id/dm-notes", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { notes = "" } = req.body;
      const userId = req.user.id;

      const session = await db.get(
        `
        SELECT 
          s.*,
          c.created_by
        FROM sessions s
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE s.id = ?`,
        [id],
      );

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      if (session.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        UPDATE sessions
        SET dm_notes = ?
        WHERE id = ?`,
        [notes, id],
      );

      res.json({ succes: true, dm_notes: notes });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to save DM notes" });
    }
  });

  router.post(
    "/session/:sessionId/maps/:mapId/walls",
    authMiddleware,
    async (req, res) => {
      try {
        const { sessionId, mapId } = req.params;
        const { x1, y1, x2, y2 } = req.body;
        const userId = req.user.id;

        const session = await db.get(
          `
          SELECT
            s.*,
            c.created_by
          FROM sessions s
          JOIN campaigns c ON s.campaign_id = c.id
          WHERE s.id = ?`,
          [sessionId],
        );

        if (!session) {
          return res.status(400).json({ error: "Session not found" });
        }

        if (session.created_by !== userId) {
          return res.status(403).json({ error: "Not allowed" });
        }

        const result = await db.run(
          `
          INSERT INTO session_map_walls
          (session_id, map_id, x1, y1, x2, y2)
          VALUES (?, ?, ?, ?, ?, ?)`,
          [sessionId, mapId, x1, y1, x2, y2],
        );

        const wall = await db.get(
          `SELECT * FROM session_map_walls WHERE id = ?`,
          [result.lastID],
        );

        io.to(`session-${sessionId}`).emit("wall-created", wall);

        res.json(wall);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to create wall" });
      }
    },
  );

  router.get(
    "/session/:sessionId/maps/:mapId/walls",
    authMiddleware,
    async (req, res) => {
      try {
        const { sessionId, mapId } = req.params;

        const walls = await db.all(
          `
          SELECT *
          FROM session_map_walls
          WHERE session_id = ?
          AND map_id = ?
          ORDER BY created_at ASC`,
          [sessionId, mapId],
        );

        res.json(walls);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch walls" });
      }
    },
  );

  router.delete("/walls/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const wall = await db.get(
        `
        SELECT
          w.*,
          c.created_by
        FROM session_map_walls w
        JOIN sessions s ON w.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        WHERE w.id = ?`,
        [id],
      );

      if (!wall) {
        return res.status(404).json({ error: "Wall not found" });
      }

      if (wall.created_by !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(`DELETE FROM session_map_walls WHERE id = ?`, [id]);

      io.to(`session-${wall.session_id}`).emit("wall-deleted", {
        id: Number(id),
        mapId: wall.map_id,
      });

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete wall" });
    }
  });

  router.post("/token/:id/statuses", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { conditionIndex, conditionName, conditionColor } = req.body;
      const userId = req.user.id;

      const token = await db.get(
        `
        SELECT
          t.*,
          c.created_by,
          ch.user_id AS character_user_id
        FROM session_map_tokens t
        JOIN sessions s ON t.session_id = s.id
        JOIN campaigns c ON s.campaign_id = c.id
        LEFT JOIN characters ch ON t.character_id = ch.id
        WHERE t.id = ?`,
        [id],
      );

      if (!token) {
        return res.status(404).json({ error: "Token not found" });
      }

      const isOwner = Number(token.created_by) === Number(userId);

      if (!isOwner) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        INSERT OR IGNORE INTO token_statuses
        (token_id, condition_index, condition_name, condition_color)
        VALUES (?, ?, ?, ?)`,
        [id, conditionIndex, conditionName, conditionColor],
      );

      const statuses = await db.all(
        `
        SELECT
          condition_index AS conditionIndex,
          condition_name AS conditionName,
          condition_color AS conditionColor
        FROM token_statuses
        WHERE token_id = ?
        ORDER BY created_at ASC`,
        [id],
      );

      io.to(`session-${token.session_id}`).emit("token-statuses-updated", {
        tokenId: Number(id),
        mapId: token.map_id,
        statuses,
      });

      res.json(statuses);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to add token status" });
    }
  });

  router.get("/token/:id/statuses", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;

      const statuses = await db.all(
        `
        SELECT
          condition_index AS conditionIndex,
          condition_name AS conditionName,
          condition_color AS conditionColor
        FROM token_statuses
        WHERE token_id = ?
        ORDER BY created_at ASC`,
        [id],
      );

      res.json(statuses);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch token statuses" });
    }
  });

  router.delete(
    `/token/:id/statuses/:conditionIndex`,
    authMiddleware,
    async (req, res) => {
      try {
        const { id, conditionIndex } = req.params;
        const userId = req.user.id;

        const token = await db.get(
          `
          SELECT
            t.*,
            c.created_by,
            ch.user_id AS character_user_id
          FROM session_map_tokens t
          JOIN sessions s ON t.session_id = s.id
          JOIN campaigns c on s.campaign_id = c.id
          LEFT JOIN characters ch ON t.character_id = ch.id
          WHERE t.id = ?`,
          [id],
        );

        if (!token) {
          return res.status(404).json({ error: "Token not found" });
        }

        const isOwner = Number(token.created_by) === Number(userId);

        if (!isOwner) {
          return res.status(403).json({ error: "Not allowed" });
        }

        await db.run(
          `
          DELETE FROM token_statuses
          WHERE token_id = ?
          AND condition_index = ?`,
          [id, conditionIndex],
        );

        const statuses = await db.all(
          `
          SELECT
            condition_index AS conditionIndex,
            condition_name AS conditionName,
            condition_color AS conditionColor
          FROM token_statuses
          WHERE token_id = ?
          ORDER BY created_at ASC`,
          [id],
        );

        io.to(`session-${token.session_id}`).emit("token-statuses-updated", {
          tokenId: Number(id),
          mapId: token.map_id,
          statuses,
        });

        res.json(statuses);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to remove token status" });
      }
    },
  );

  return router;
};

export default createSessionRoutes;
