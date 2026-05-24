import { getMonster } from "./getMonster.js";
import { calculateEncounterDifficulty } from "./calculateEncounterDifficulty.js";
import { rollDice } from "./rollDice.js";
import { searchTimeline } from "./searchTimeline.js";

export const runDmAssistantTool = async (toolCall, context = {}) => {
  const getMonsterMatch = toolCall.match(/\[TOOL:getMonster\s+(.+?)\]/i);

  if (getMonsterMatch) {
    const monsterName = getMonsterMatch[1].trim();

    return {
      tool: "getMonster",
      input: monsterName,
      result: await getMonster(monsterName),
    };
  }

  const difficultyMatch = toolCall.match(
    /\[TOOL:calculateEncounterDifficulty\s+([\s\S]+?)\]/i,
  );

  if (difficultyMatch) {
    return {
      tool: "calculateEncounterDifficulty",
      input: payload,
      result: await calculateEncounterDifficulty({
        party: context.party || [],
        monsters: context.monsters || [],
      }),
    };
  }

  const rollDiceMatch = toolCall.match(/\[TOOL:rollDice\s+(.+?)\]/i);

  if (rollDiceMatch) {
    const expression = rollDiceMatch[1].trim();

    return {
      tool: "rollDice",
      input: expression,
      result: rollDice(expression),
    };
  }

  const searchTimelineMatch = toolCall.match(
    /\[TOOL:searchTimeline\s+(.+?)\]/i,
  );

  if (searchTimelineMatch) {
    const query = searchTimelineMatch[1].trim();

    return {
      tool: "searchTimeline",
      input: query,
      result: await searchTimeline({
        db: context.db,
        sessionId: context.sessionId,
        query,
      }),
    };
  }

  return null;
};
