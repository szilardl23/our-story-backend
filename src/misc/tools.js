import { getDB } from "../config/db.js";

export const tools = [
  {
    type: "function",
    name: "roll_dice",
    description: "Roll a dice with a given number of sides",
    parameters: {
      type: "object",
      properties: {
        sides: { type: "number" },
      },
      required: ["sides"],
    },
  },
  {
    type: "function",
    name: "get_player_information",
    description: "Get current player information",
    parameters: {
      type: "object",
      properties: {},
    },
  },
];

export async function runTool(toolCall, context) {
  const { name, arguments: args } = toolCall;
  const { characterId } = context;

  const db = getDB();

  switch (name) {
    case "roll_dice":
      const roll = Math.floor(Math.random() * args.sides) + 1;
      return { roll };

    case "get_player_information":
      const character = await db.get(
        "SELECT name, race, character_class FROM characters WHERE id = ?",
        [characterId],
      );

      if (!character) {
        return { error: "Character not found" };
      }

      return character;

    default:
      return { error: "Unknown tool" };
  }
}
