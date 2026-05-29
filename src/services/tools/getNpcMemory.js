export const getNpcMemory = async ({ db, campaignId, npcName }) => {
  const memories = await db.all(
    `
    SELECT
      id,
      npc_name AS npcName,
      memory,
      created_at AS createdAt
    FROM npc_memories,
    WHERE campaign_id = ?
    AND LOWER(npc_name) LIKE LOWER(?)
    ORDER BY updated_at DESC, id DESC
    LIMIT 10`,
    [campaignId, `%${npcName}`],
  );

  return {
    success: true,
    npcName,
    count: memories.length,
    memories,
  };
};
