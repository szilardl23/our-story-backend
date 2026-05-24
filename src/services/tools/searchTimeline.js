export const searchTimeline = async ({ db, sessionId, query }) => {
  const search = `%${query.trim()}%`;

  if (!query?.trim()) {
    return {
      success: false,
      error: "Search query is required.",
      result: [],
    };
  }

  const summaryResults = await db.all(
    `
    SELECT
      st.id AS timelineId,
      st.created_at AS createdAt,
      'summary' AS type,
      s.id AS refId,
      s.content AS content,
      NULL AS title
    FROM session_timeline st
    JOIN summaries s ON st.ref_id = s.id
    WHERE st.session_id = ?
    AND st.type = 'summary'
    AND s.content LIKE ?
    ORDER BY st.created_at ASC, st.id ASC`,
    [sessionId, search],
  );

  const encounterResults = await db.all(
    `
    SELECT DISTINCT
      st.id AS timelineId,
      st.created_at AS createdAt,
      'encounter' AS type,
      e.id AS refId,
      NULL AS content,
      e.title AS title
    FROM session_timeline st
    JOIN encounters e ON st.ref_id = e.id
    LEFT JOIN encounter_participants ep ON ep.encounter_id = e.id
    WHERE st.session_id = ?
    AND st.type = 'encounter'
    AND (
      e.title LIKE ?
      OR ep.name LIKE ?
      OR ep.type LIKE ?
    )
    ORDER BY st.created_at ASC, st.id ASC`,
    [sessionId, search, search, search],
  );

  const results = [...summaryResults, ...encounterResults]
    .sort((a, b) => {
      if (a.createdAt === b.createdAt) {
        return a.timelineId - b.timelineId;
      }

      return new Date(a.createdAt) - new Date(b.createdAt);
    })
    .slice(0, 10);

  return {
    success: true,
    query,
    count: results.length,
    results,
  };
};
