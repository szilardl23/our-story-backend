import express from "express";

import { createDmAssistantAgent } from "../services/dmAssistantAgent.js";

import { getMonster } from "../services/tools/getMonster.js";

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

        const reply = await dmAssistantAgent({
          db,
          sessionId,
          dmNotes: session.dm_notes,
          timelineContext,
          partyContext,
          homebrewMonsters,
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

  return router;
};
