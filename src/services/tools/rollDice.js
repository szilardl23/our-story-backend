const parseDiceExpression = (expression) => {
  const cleaned = expression.replace(/\s+/g, "").toLowerCase();

  const match = cleaned.match(/^(\d*)d(4|6|8|10|12|20)([+-]\d+)?$/);

  if (!match) {
    return null;
  }

  return {
    count: Number(match[1] || 1),
    sides: Number(match[2]),
    modifier: Number(match[3] || 0),
  };
};

export const rollDice = (expression) => {
  const parsed = parseDiceExpression(expression);

  if (!parsed) {
    return {
      success: false,
      error: "Invalid dice expression. Use formats like d20, 2d6 or 1d8+3.",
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
    count: parsed.count,
    sides: parsed.sides,
    modifier: parsed.modifier,
    rolls,
    rollTotal,
    total,
  };
};
