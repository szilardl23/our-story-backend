export const searchCampaignMemory = async ({
  db,
  campaignId,
  currentSessionId,
  query,
}) => {
  if (!query?.trim()) {
    return {
      success: false,
      error: "Search query is required.",
      results: [],
    };
  }

  const search = `%${query.trim()}%`;

  const results = await db.all(
    `
    SELECT
      sr.id,
      sr.session_id AS sessionId,
      s.name AS sessionName,
      sr.recap,
      sr.created_at AS createdAt,
      sr.updated_at AS updatedAt
    FROM session_recaps sr
    JOIN sessions s ON s.id = sr.session_id
    WHERE sr.campaign_id = ?
    AND sr.session_id != ?
    AND (
      sr.recap LIKE ?
      OR s.name LIKE ?
    )
    ORDER BY sr.created_at ASC, sr.id ASC
    LIMIT 10`,
    [campaignId, currentSessionId, search, search],
  );

  return {
    success: true,
    query,
    count: results.length,
    results,
  };
};
