import { tools, runTool } from "../misc/tools.js";

const npc = {
  name: "Szilárd",
  personality: "ancient, cryptic, slightly arrogant necromancer",
  style: "speaks clearly and gives direct answers",
};

export function createNpcAgent(openai) {
  return async function npcAgent({ userMessage, history, characterId }) {
    const systemPrompt = `
      You are ${npc.name}, an NPC in a Dungeons and Dragons world.

      Personality: ${npc.personality}

      Style: ${npc.style}

      Rules:
      - Stay in character at all times
      - Never mention you are an AI
      - You may use tools when needed (dice rolls, stats)
      `;

    const response = await openai.responses.create({
      model: "gpt-5",
      input: [
        { role: "system", content: systemPrompt },
        ...history,
        { role: "user", content: userMessage },
      ],
      tools,
    });

    const toolCall = response.output?.find((item) => item.type === "tool_call");

    if (toolCall) {
      const result = await runTool(toolCall, { characterId });

      const finalResponse = await openai.responses.create({
        model: "gpt-5",
        input: [
          { role: "system", content: systemPrompt },
          ...history,
          { role: "user", content: userMessage },
          {
            role: "tool",
            content: JSON.stringify(result),
          },
        ],
      });

      return finalResponse.output_text;
    }

    return response.output_text;
  };
}
