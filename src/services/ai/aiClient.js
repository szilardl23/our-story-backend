const normalizeBaseUrl = (baseUrl = "") => {
  return baseUrl.replace(/\/$/, "");
};

export const createAiClient = ({ provider, baseUrl, model, apiKey }) => {
  const normalizeBaseUrl = normalizeBaseUrl(baseUrl);

  const chat = async ({ messages, stream = false }) => {
    try {
      if (provider === "ollama") {
        return await fetch(`${baseUrl}/api/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            stream,
            messages,
          }),
        });
      }

      if (provider === "openai" || provider === "openai-compatible") {
        return await fetch(`${normalizeBaseUrl}/v1/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            model,
            stream,
            messages,
          }),
        });
      }

      throw new Error(`Unsupported AI provider: ${provider}`);
    } catch (err) {
      console.error("AI provider connection failed:", err);

      throw new Error(
        `Could not connect to AI provider at ${normalizeBaseUrl}. Check the URL, model, API key and make sure the AI server is running.`,
      );
    }
  };

  return { chat };
};
