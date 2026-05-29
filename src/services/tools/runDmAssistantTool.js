import { getMonster } from "./getMonster.js";
import { calculateEncounterDifficulty } from "./calculateEncounterDifficulty.js";
import { rollDice } from "./rollDice.js";
import { searchTimeline } from "./searchTimeline.js";
import { searchCampaignMemory } from "./searchCampaignMemory.js";
import { getNpcMemory } from "./getNpcMemory.js";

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
    /\[TOOL:calculateEncounterDifficulty\]/i,
  );

  if (difficultyMatch) {
    return {
      tool: "calculateEncounterDifficulty",
      input: {
        party: context.party || [],
        monsters: context.monsters || [],
      },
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

  const searchCampaignMemoryMatch = toolCall.match(
    /\[TOOL:searchCampaignMemory\s+(.+?)\]/i,
  );

  if (searchCampaignMemoryMatch) {
    const query = searchCampaignMemoryMatch[1].trim();

    return {
      tool: "searchCampaignMemory",
      input: query,
      result: await searchCampaignMemory({
        db: context.db,
        campaignId: context.campaignId,
        currentSessionId: context.sessionId,
        query,
      }),
    };
  }

  const npcMemoryMatch = toolCall.match(/\[TOOL:getNpcMemory\s+(.+?)\]/i);

  if (npcMemoryMatch) {
    const npcName = npcMemoryMatch[1].trim();

    return {
      tool: "getNpcMemory",
      input: npcName,
      result: await getNpcMemory({
        db: context.db,
        campaignId: context.campaignId,
        npcName,
      }),
    };
  }

  return null;
};
