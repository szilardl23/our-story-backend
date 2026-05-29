export const getUserAiSettings = async (db, userId) => {
  const settings = await db.get(
    `
    SELECT
      provider,
      base_url AS baseUrl,
      model
    FROM user_ai_settings
    WHERE user_id = ?`,
    [userId],
  );

  return {
    provider: settings?.provider || "ollama",
    baseUrl:
      settings?.baseUrl?.trim() ||
      process.env.DEFAULT_AI_BASE_URL ||
      "http://host.docker.internal:11434",
    model: settings?.model || process.env.DEFAULT_AI_MODEL || "llama3",
    apikey: settings?.apiKey || "",
  };
};
