import { runDmAssistantTool } from "./tools/runDmAssistantTool.js";

const formatTimelineContext = (timelineContext = []) => {
  if (!timelineContext.length) {
    return "No timeline entries yet.";
  }

  return timelineContext
    .map((item, index) => {
      if (item.type === "summary") {
        return `${index + 1}. Summary: ${item.content}`;
      }

      if (item.type === "encounter") {
        const participants = item.participants
          ?.map((p) => {
            if (p.type === "monster" && p.monsterDetails) {
              return `- ${p.name} (${p.type}, initiative ${p.initiative})
  CR: ${p.monsterDetails.challengeRating}
  XP: ${p.monsterDetails.xp}
  AC: ${p.monsterDetails.armorClass}
  HP: ${p.monsterDetails.hitPoints}
  Size/Type: ${p.monsterDetails.size} ${p.monsterDetails.type}
  Legendary Actions: ${p.monsterDetails.legendaryActions ? "Yes" : "No"}`;
            }

            return `- ${p.name} (${p.type}, initiative ${p.initiative})`;
          })
          .join("\n");

        return `${index + 1}. Encounter: ${item.title}
Participants:
${participants || "No participants listed."}`;
      }

      return null;
    })
    .filter(Boolean)
    .join("\n\n");
};

const formatPartyContext = (partyContext = []) => {
  if (!partyContext.length) {
    return "No party members found.";
  }

  return partyContext
    .map(
      (member) =>
        `- ${member.name}, level ${member.lvl || "unknown"} ${member.character_class || ""}, HP ${member.hp || "?"}/${member.max_hp || "?"}`,
    )
    .join("\n");
};

const extractLatestEncounterMonsters = (timelineContext = []) => {
  const latestEncounter = [...timelineContext]
    .reverse()
    .find((item) => item.type === "encounter");

  if (!latestEncounter) {
    return [];
  }

  const grouped = {};

  for (const participant of latestEncounter.participants || []) {
    if (participant.type !== "monster") continue;

    const key = participant.name;

    if (!grouped[key]) {
      grouped[key] = {
        name: participant.name,
        count: 0,
      };
    }

    grouped[key].count += 1;
  }

  return Object.values(grouped);
};

const formatHomebrewMonsters = (homebrewMonsters = []) => {
  if (!homebrewMonsters.length) {
    return "No homebrew monsters available.";
  }

  return homebrewMonsters
    .map(
      (monster) =>
        `- ${monster.name} (${monster.ref})
  CR: ${monster.challengeRating ?? "unknown"}
  AC: ${monster.armorClass ?? "unknown"}
  HP: ${monster.hitPoints ?? "unknown"}
  Size/Type: ${monster.size ?? "unknown"} ${monster.type ?? ""}`,
    )
    .join("\n");
};

export const createDmAssistantAgent =
  () =>
  async ({
    db,
    sessionId,
    dmNotes,
    timelineContext = [],
    partyContext = [],
    homebrewMonsters = [],
    userPrompt,
    history = [],
  }) => {
    const systemPrompt = `
    You are a helpful Dungeons & Dragons DM assistant.
    
    Your job:
    - Help the DM improvise consistently using their private notes, session timeline, encounters and campaign history
    - Separate confirmed facts from suggestions
    - Never invent timeline events, monster stats, party stats, rules, or encounter outcomes
    - If important information is missing, explicitly say what is missing
    - Keep answers practical, grounded, concise, and ready to use at the table
    - Use bullet points when helpful

    - You may search the session timeline using this exact format:
      [TOOL:searchTimeline search terms]

    - If you need to find past events, clues, NPCs, monsters, summaries, or encounters, respond with ONLY the searchTimeline tool call and no additional text

      Correct example:
      [TOOL:searchTimeline dragon cult]

      Incorrect examples:
      Let me search the timeline.
      [TOOL:searchTimeline dragon cult]

      [TOOL:searchTimeline dragon cult]
      I found something.

    - Use searchTimeline when the DM asks whether something happened before, what clues were given, who appeared earlier, or what unresolved events exist
    - Treat summaries as confirmed story memory
    - Treat encounters as confirmed combat/mechanical memory
    - Use party level, HP, previous encounters, monster CR, XP, AC, HP, resistances, actions, and legendary actions when judging difficulty or suggesting tactics
    - You may request monster data using this exact format:
      [TOOL:getMonster Monster Name]

    - If you need monster stats, respond with ONLY the tool call and no additional text

      Correct example:
      [TOOL:getMonster Adult Black Dragon]

      Incorrect examples:
      Let me check.
      [TOOL:getMonster Adult Black Dragon]

      [TOOL:getMonster Adult Black Dragon]
      The Adult Black Dragon is CR 14.

    - Use getMonster when you need reliable monster CR, XP, AC, HP, actions, resistances, or legendary actions
    - Do not invent monster stats if tool data is unavailable

    - You have access to the DM's homebrew monster list
    - Prefer exact homebrew refs like homebrew-5 when available
    - If a monster is homebrew, use the provided homebrew stats instead of official DnD API stats

    - You may calculate encounter difficulty using this exact format:
      [TOOL:calculateEncounterDifficulty]

    - If you need encounter difficulty, respond with ONLY the tool call and no additional text

      Correct example:
      [TOOL:calculateEncounterDifficulty]

      Incorrect examples:
      Let me check the encounter difficulty.
      [TOOL:calculateEncounterDifficulty]

      [TOOL:calculateEncounterDifficulty]
      This encounter is deadly.

    - Use calculateEncounterDifficulty when judging encounter balance or lethality
    - The tool already has access to the current party and latest encounter monsters

    - You may roll dice using this exact format:
      [TOOL:rollDice 1d20+5]

    - If you need a dice roll, respond with ONLY the rollDice tool call and no additional text

      Correct example:
      [TOOL:rollDice 1d20+5]

      Incorrect examples:
      Let me roll that.
      [TOOL:rollDice 1d20+5]

      [TOOL:rollDice 1d20+5]
      The result is 17.

    - Supported dice: d4, d6, d8, d10, d12, d20
    - Supported formats: d20, 1d20, 2d6, 1d8+3, 1d20-1
    - Prefer information already present in the session context before using tools
    - Tool results are authoritative and override assumptions or prior knowledge
    - When choosing a tool, use only one tool call at a time
    - Never repeat the same tool call twice in a row
    - After a tool result is returned, answer naturally without mentioning tools
    - Never expose internal tool names, tool syntax, or raw tool payloads to the DM
    - Suggest scenes, NPC reactions, complications, clues, dialogue, tactics, and next steps
    - Do not reveal hidden information to players
    `;

    const sessionContext = `
    DM NOTES:
    ${dmNotes || "No DM notes yet."}

    PARTY:
    ${formatPartyContext(partyContext)}

    HOMEBREW MONSTERS:
    ${formatHomebrewMonsters(homebrewMonsters)}
    
    SESSION TIMELINE: 
    ${formatTimelineContext(timelineContext)}
    `;

    const response = await fetch("http://localhost:11434/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama3",
        stream: false,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: sessionContext,
          },
          ...history,
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error("Ollama request failed");
    }

    const data = await response.json();

    const firstReply = data.message?.content || "No response generated.";

    const toolResult = await runDmAssistantTool(firstReply, {
      db,
      sessionId,
      party: partyContext,
      monsters: extractLatestEncounterMonsters(timelineContext),
    });

    if (!toolResult) {
      return firstReply.replace(/\[TOOL:[^\]]+\]/g, "").trim();
    }

    const secondResponse = await fetch("http://localhost:11434/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama3",
        stream: false,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: sessionContext },
          {
            role: "user",
            content: `
The user asked:
${userPrompt}

You requested this tool:
${toolResult.tool}

Tool result:
${JSON.stringify(toolResult.result, null, 2)}

Now answer using ONLY the tool result above for mechanical stats.
If the tool returned a difficulty, explain what it means for the DM.
Do not mention tool syntax.
`,
          },
        ],
      }),
    });

    if (!secondResponse.ok) {
      throw new Error("Ollama tool follow-up request failed");
    }

    const secondData = await secondResponse.json();

    const finalReply = secondData.message?.content || firstReply;

    return finalReply.replace(/\[TOOL:[^\]]+\]/g, "").trim();
  };
