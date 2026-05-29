import express from "express";

import { createDmAssistantAgent } from "../services/dmAssistantAgent.js";

import { getMonster } from "../services/tools/getMonster.js";

import { getUserAiSettings } from "../services/ai/getUserAiSettings.js";
import { createAiClient } from "../services/ai/aiClient.js";

export const createDmAssistantRoutes = ({ db, authMiddleware }) => {
  const router = express.Router();

  const getOwnedSession = async (sessionId, userId) => {
    return db.get(
      `
      SELECT
        s.*,
        c.created_by
      FROM sessions s
      JOIN campaigns c ON c.id = s.campaign_id
      WHERE s.id = ?
      AND c.created_by = ?`,
      [sessionId, userId],
    );
  };

  const getHomebrewMonster = async (monsterRefOrName, userId) => {
    const homebrewIdMatch = String(monsterRefOrName).match(/^homebrew-(\d+)$/);

    if (homebrewIdMatch) {
      const monster = await db.get(
        `
        SELECT *
        FROM homebrew_monsters
        WHERE id = ?
        AND user_id = ?`,
        [homebrewIdMatch[1], userId],
      );

      if (!monster) return null;

      return {
        found: true,
        source: "homebrew",
        id: monster.id,
        name: monster.name,
        ...JSON.parse(monster.monster_data),
      };
    }

    const monster = await db.get(
      `
      SELECT *
      FROM homebrew_monsters
      WHERE LOWER(name) = LOWER(?)
      AND user_id = ?`,
      [monsterRefOrName, userId],
    );

    if (!monster) return null;

    return {
      found: true,
      source: "homebrew",
      id: monster.id,
      name: monster.name,
      ...JSON.parse(monster.monster_data),
    };
  };

  const getSessionTimelineContext = async (sessionId, userId) => {
    const rows = await db.all(
      `
      SELECT
        st.id AS timeline_id,
        st.type,
        st.created_at,
        s.content AS summary_content,
        e.id AS encounter_id,
        e.title AS encounter_title
      FROM session_timeline st
      LEFT JOIN summaries s
        ON st.type = 'summary' AND st.ref_id = s.id
      LEFT JOIN encounters e
        ON st.type = 'encounter' AND st.ref_id = e.id
      WHERE st.session_id = ?
      ORDER BY st.created_at ASC, st.id ASC`,
      [sessionId],
    );

    const timeline = [];

    for (const row of rows) {
      if (row.type === "summary") {
        timeline.push({
          type: "summary",
          content: row.summary_content,
        });
      }

      if (row.type === "encounter") {
        const participants = await db.all(
          `
          SELECT
            type,
            ref_id,
            name,
            initiative
          FROM encounter_participants
          WHERE encounter_id = ?
          ORDER BY initiative DESC`,
          [row.encounter_id],
        );

        const detailedParticipants = await Promise.all(
          participants.map(async (participant) => {
            if (participant.type !== "monster") {
              return participant;
            }

            const monsterDetails =
              (await getHomebrewMonster(
                participant.ref_id || participant.name,
                userId,
              )) || (await getMonster(participant.ref_id || participant.name));

            return {
              ...participant,
              monsterDetails,
            };
          }),
        );

        timeline.push({
          type: "encounter",
          title: row.encounter_title,
          participants: detailedParticipants,
        });
      }
    }

    return timeline;
  };

  const getPartyContext = async (sessionId) => {
    const party = await db.all(
      `
      SELECT
        ch.name,
        ch.lvl,
        ch.character_class,
        ch.hp,
        ch.max_hp
      FROM sessions s
      JOIN campaign_characters cc ON cc.campaign_id = s.campaign_id
      JOIN characters ch ON ch.id = cc.character_id
      WHERE s.id = ?
      ORDER BY ch.name ASC`,
      [sessionId],
    );

    return party;
  };

  const getHomebrewMonsterContext = async (userId) => {
    const monsters = await db.all(
      `
      SELECT 
        id, 
        name,
        monster_data
      FROM homebrew_monsters
      WHERE user_id = ?
      ORDER BY name ASC`,
      [userId],
    );

    return monsters.map((monster) => {
      const data = JSON.parse(monster.monster_data);

      return {
        id: monster.id,
        ref: `homebrew-${monster.id}`,
        name: monster.name,
        challengeRating:
          data.challengeRating || data.challenge_rating || data.cr,
        armorClass: data.armorClass || data.armor_class || data.ac,
        hitPoints: data.hitPoints || data.hit_points || data.hp,
        type: data.type,
        size: data.size,
      };
    });
  };

  const getPreviousSessionRecaps = async (campaignId, currentSessionId) => {
    return db.all(
      `
      SELECT
        sr.id,
        sr.session_id AS sessionId,
        s.name AS sessionName,
        sr.recap,
        sr.created_at AS createdAt
      FROM session_recaps sr
      JOIN sessions s ON s.id = sr.session_id
      WHERE sr.campaign_id = ?
      AND sr.session_id != ?
      ORDER BY s.created_at ASC, sr.created_at ASC`,
      [campaignId, currentSessionId],
    );
  };

  const saveSessionRecap = async ({ sessionId, campaignId, recap }) => {
    return db.run(
      `
      INSERT INTO session_recaps (session_id, campaign_id, recap, updated_at)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(session_id)
      DO UPDATE SET
        recap = excluded.recap,
        updated_at = CURRENT_TIMESTAMP`,
      [sessionId, campaignId, recap],
    );
  };

  router.post(
    "/sessions/:sessionId/dm-assistant",
    authMiddleware,
    async (req, res) => {
      try {
        const userId = req.user.id;
        const { sessionId } = req.params;
        const { prompt } = req.body;

        const session = await getOwnedSession(sessionId, userId);

        if (!session) {
          return res
            .status(403)
            .json({ error: "Only the DM can use this assistant" });
        }

        const previousSessionRecaps = await getPreviousSessionRecaps(
          session.campaign_id,
          sessionId,
        );

        const homebrewMonsters = await getHomebrewMonsterContext(userId);

        const timelineContext = await getSessionTimelineContext(
          sessionId,
          userId,
        );
        const partyContext = await getPartyContext(sessionId);

        if (!prompt?.trim()) {
          return res.status(400).json({ error: "Prompt is required" });
        }

        await db.run(
          `
            INSERT INTO dm_assistant_messages (session_id, role, content)
            VALUES (?, ?, ?)`,
          [sessionId, "user", prompt],
        );

        const history = await db.all(
          `
          SELECT
            role,
            content
          FROM dm_assistant_messages
          WHERE session_id = ?
          ORDER BY created_at DESC, id DESC
          LIMIT 10`,
          [sessionId],
        );

        const dmAssistantAgent = createDmAssistantAgent();

        const aiSettings = await getUserAiSettings(db, userId);
        const aiClient = createAiClient(aiSettings);

        const reply = await dmAssistantAgent({
          aiClient,
          aiProvider: aiSettings.provider,
          db,
          sessionId,
          campaignId: session.campaign_id,
          dmNotes: session.dm_notes,
          timelineContext,
          partyContext,
          homebrewMonsters,
          previousSessionRecaps,
          userPrompt: prompt,
          history: history.reverse(),
        });

        await db.run(
          `
          INSERT INTO dm_assistant_messages (session_id, role, content)
          VALUES (?, ?, ?)`,
          [sessionId, "assistant", reply],
        );

        res.json({ reply });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "DM assistant failed" });
      }
    },
  );

  router.get(
    "/sessions/:sessionId/dm-assistant/messages",
    authMiddleware,
    async (req, res) => {
      try {
        const userId = req.user.id;
        const { sessionId } = req.params;

        const session = await getOwnedSession(sessionId, userId);

        if (!session) {
          return res
            .status(403)
            .json({ error: "Only the DM can access this chat" });
        }

        const messages = await db.all(
          `
          SELECT
            id,
            role,
            content,
            created_at
          FROM dm_assistant_messages
          WHERE session_id = ?
          ORDER BY created_at ASC, id ASC`,
          [sessionId],
        );

        res.json({ messages });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to load assistant messages" });
      }
    },
  );

  router.post(
    "/sessions/:sessionId/generate-recap",
    authMiddleware,
    async (req, res) => {
      try {
        const userId = req.user.id;
        const { sessionId } = req.params;

        const session = await getOwnedSession(sessionId, userId);

        if (!session) {
          return res
            .status(403)
            .json({ error: "Only the DM can generate recaps" });
        }

        const timelineContext = await getSessionTimelineContext(
          sessionId,
          userId,
        );
        const partyContext = await getPartyContext(sessionId);
        const homebrewMonsters = await getHomebrewMonsterContext(userId);
        const previousSessionRecaps = await getPreviousSessionRecaps(
          session.campaign_id,
          sessionId,
        );

        const dmAssistantAgent = createDmAssistantAgent();

        const aiSettings = await getUserAiSettings(db, userId);

        const aiClient = createAiClient(aiSettings);

        const recap = await dmAssistantAgent({
          aiClient,
          db,
          sessionId,
          campaignId: session.campaign_id,
          dmNotes: session.dm_notes,
          timelineContext,
          partyContext,
          homebrewMonsters,
          previousSessionRecaps,
          userPrompt: `
          Generate a concise but information-dense session recap for long-term campaign memory.

          Include:
          - Major story events
          - Important NPCs
          - Clues discovered
          - Encounters/combat outcomes
          - Unresolved hooks
          - Consequences or things to remember next session

          Write it as DM-facing campaign memory.
          `,
          history: [],
        });

        await saveSessionRecap({
          sessionId,
          campaignId: session.campaign_id,
          recap,
        });

        res.json({ recap });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to generate session recap" });
      }
    },
  );

  router.put("/sessions/:sessionId/recap", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const { sessionId } = req.params;
      const { recap } = req.body;

      const session = await getOwnedSession(sessionId, userId);

      if (!session) {
        return res.status(403).json({ error: "Only the DM can save recaps" });
      }

      if (!recap?.trim()) {
        return res.status(400).json({ error: "Recap is required " });
      }

      await saveSessionRecap({
        sessionId,
        campaignId: session.campaign_id,
        recap,
      });

      res.json({ recap });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to save recap " });
    }
  });

  router.get("/sessions/:sessionId/recap", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const { sessionId } = req.params;

      const session = await getOwnedSession(sessionId, userId);

      if (!session) {
        return res.status(403).json({ error: "Only the DM can view recaps" });
      }

      const recap = await db.get(
        `
          SELECT recap
          FROM session_recaps
          WHERE session_id = ?`,
        [sessionId],
      );

      res.json({ recap: recap?.recap || "" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch recap" });
    }
  });

  router.post(
    "/sessions/:sessionId/dm-assistant/stream",
    authMiddleware,
    async (req, res) => {
      try {
        const userId = req.user.id;
        const { sessionId } = req.params;
        const { prompt } = req.body;

        const session = await getOwnedSession(sessionId, userId);

        if (!session) {
          return res
            .status(403)
            .json({ error: "Only the DM can use this assistant." });
        }

        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");

        await db.run(
          `
          INSERT INTO dm_assistant_messages (session_id, role, content)
          VALUES (?, ?, ?)`,
          [sessionId, "user", prompt],
        );

        const timelineContext = await getSessionTimelineContext(
          sessionId,
          userId,
        );
        const partyContext = await getPartyContext(sessionId);
        const homebrewMonsters = await getHomebrewMonsterContext(userId);
        const previousSessionRecaps = await getPreviousSessionRecaps(
          session.campaign_id,
          sessionId,
        );

        const history = await db.all(
          `
          SELECT
            role,
            content
          FROM dm_assistant_messages
          WHERE session_id = ?
          ORDER BY created_at DESC, id DESC
          LIMIT 10`,
          [sessionId],
        );

        const dmAssistantAgent = createDmAssistantAgent();

        const aiSettings = await getUserAiSettings(db, userId);

        const aiClient = createAiClient(aiSettings);

        let fullReply = "";

        await dmAssistantAgent({
          aiClient,
          db,
          sessionId,
          campaignId: session.campaign_id,
          dmNotes: session.dm_notes,
          timelineContext,
          partyContext,
          homebrewMonsters,
          previousSessionRecaps,
          userPrompt: prompt,
          history: history.reverse(),
          onToken: (chunk) => {
            fullReply += chunk;
            res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
          },
        });

        await db.run(
          `
          INSERT INTO dm_assistant_messages (session_id, role, content)
          VALUES (?, ?, ?)`,
          [sessionId, "assistant", fullReply],
        );

        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      } catch (err) {
        console.error(err);
      }
    },
  );

  router.post(
    "/campaigns/:campaignId/npc-memories",
    authMiddleware,
    async (req, res) => {
      try {
        const userId = req.user.id;
        const { campaignId } = req.params;
        const { npcName, memory } = req.body;

        const campaign = await db.get(
          `
          SELECT *
          FROM campaigns
          WHERE id = ?
          AND created_by = ?`,
          [campaignId, userId],
        );

        if (!campaign) {
          return res.status(403).json({
            error: "Only the DM can manage NPC memories.",
          });
        }

        await db.run(
          `
          INSERT INTO npc_memories (
          campaign_id,
          npc_name,
          memory,
          updated_at
          )
          VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
          [campaignId, npcName.trim(), memory.trim()],
        );

        res.json({ success: true });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to save NPC memory." });
      }
    },
  );

  router.put("/ai-settings", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const { baseUrl, model } = req.body;

      const normalizedProvider = provider || "ollama";
      const normalizedBaseUrl = baseUrl?.trim() || null;
      const normalizedModel = model?.trim() || "llama3";
      const normalizedApiKey = apiKey?.trim() || null;

      await db.run(
        `
        INSERT INTO user_ai_settings (user_id, provider, base_url, model, api_key, update_at)
        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id)
        DO UPDATE SET
          provider = excluded.provider,
          base_url = excluded.base_url,
          model = excluded.model,
          api_key = COALESCE(excluded.api_key, user_ai_settings.api_key)
          update_at = CURRENT_TIMESTAMP`,
        [
          userId,
          normalizedProvider,
          normalizedBaseUrl,
          normalizedModel,
          normalizedApiKey,
        ],
      );

      res.json({
        provider: "ollama",
        baseUrl: normalizedBaseUrl,
        model: normalizedModel,
        hasApiKey: !!normalizedApiKey,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to save AI settings" });
    }
  });

  router.get("/ai-settings", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;

      const settings = await db.get(
        `
      SELECT
        provider,
        base_url AS baseUrl,
        model,
        api_key AS apiKey
      FROM user_ai_settings
      WHERE user_id = ?`,
        [userId],
      );

      res.json({
        provider: settings?.provider || "ollama",
        baseUrl: settings?.baseUrl || "",
        model: settings?.model || "llama3",
        hasApiKey: !!settings?.apiKey,
      });
    } catch (err) {
      console.error(err);

      res.status(500).json({
        error: "Failed to fetch AI settings",
      });
    }
  });

  router.post("/ai-settings/test", authMiddleware, async (req, res) => {
    try {
      const { provider, baseUrl, model, apiKey } = req.body;

      const normalizedProvider = provider || "ollama";
      const normalizedBaseUrl =
        baseUrl?.trim() ||
        process.env.DEFAULT_AI_BASE_URL ||
        "http://host.docker.internal:11434";

      const normalizedModel =
        model?.trim() || process.env.DEFAULT_AI_MODEL || "llama3";

      const aiClient = createAiClient({
        provider: normalizedProvider,
        baseUrl: normalizedBaseUrl,
        model: normalizedModel,
        apiKey,
      });

      const response = await aiClient.chat({
        stream: false,
        messages: [
          {
            role: "user",
            content: "Reply with exactly: ok",
          },
        ],
      });

      if (!response.ok) {
        const errorText = await response.text();

        return res.status(400).json({
          success: false,
          error: `AI server responded with ${response.status}`,
          details: errorText,
        });
      }

      const data = await response.json();

      res.json({
        success: true,
        provider: normalizedProvider,
        model: normalizedModel,
        baseUrl: normalizedBaseUrl,
        reply:
          normalizedProvider === "openai" ||
          normalizedProvider === "openai-compatible"
            ? data.choices?.[0]?.message?.content || ""
            : data.message?.content || "",
      });
    } catch (err) {
      console.error(err);

      res.status(400).json({
        success: false,
        error: "Could not connect to AI server",
        details: err.message,
      });
    }
  });

  return router;
};
