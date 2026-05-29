const parseDiceExpression = (expression) => {
  const cleaned = expression.replace(/\s+/g, "").toLowerCase();

  const hasAdvantage = /\b(adv|advantage)\b/.test(cleaned);
  const hasDisadvantage = /\b(dis|disadvantage)\b/.test(cleaned);

  const dicePart = cleaned
    .replace(/\b(adv|advantage|dis|disadvantage)\b/g, "")
    .replace(/\s+/g, "");

  const match = cleaned.match(/^(\d*)d(4|6|8|10|12|20)([+-]\d+)?$/);

  if (!match) {
    return null;
  }

  return {
    count: Number(match[1] || 1),
    sides: Number(match[2]),
    modifier: Number(match[3] || 0),
    advantage: hasAdvantage,
    disadvantage: hasDisadvantage,
  };
};

export const rollDice = (expression) => {
  const parsed = parseDiceExpression(expression);

  if (!parsed) {
    return {
      success: false,
      error:
        "Invalid dice expression. Use formats like d20, 2d6, 1d8+3 or 1d20 + 4 advantage.",
    };
  }

  if (parsed.advantage && parsed.disadvantage) {
    parsed.advantage = false;
    parsed.disadvantage = false;
  }

  if (
    parsed.sides === 20 &&
    parsed.count === 1 &&
    (parsed.advantage || parsed.disadvantage)
  ) {
    const rolls = [
      Math.floor(Math.random() * 20) + 1,
      Math.floor(Math.random() * 20) + 1,
    ];

    const keptRoll = parsed.advantage ? Math.max(...rolls) : Math.min(...rolls);
    const total = keptRoll + parsed.modifier;

    return {
      success: true,
      expression,
      mode: parsed.advantage ? "advantage" : "disadvantage",
      rolls,
      keptRoll,
      modifier: parsed.modifier,
      total,
    };
  }

  const rolls = Array.from(
    { length: parsed.count },
    () => Math.floor(Math.random() * parsed.sides) + 1,
  );

  const rollTotal = rolls.reduce((sum, value) => sum + value, 0);
  const total = rollTotal + parsed.modifier;

  return {
    success: true,
    expression,
    mode: "normal",
    count: parsed.count,
    sides: parsed.sides,
    modifier: parsed.modifier,
    rolls,
    rollTotal,
    total,
  };
};
