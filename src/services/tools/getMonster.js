const monsterCache = new Map();

export const toMonsterSlug = (name = "") =>
  name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const getMonster = async (monsterNameOrIndex) => {
  const index = toMonsterSlug(monsterNameOrIndex);

  if (monsterCache.get(index)) {
    return monsterCache.get(index);
  }

  const response = await fetch(
    `https://www.dnd5eapi.co/api/2014/monsters/${index}`,
  );

  if (!response.ok) {
    return {
      found: false,
      query: monsterNameOrIndex,
      index,
      error: "Monster not found",
    };
  }

  const monster = await response.json();

  const result = {
    found: true,
    index: monster.index,
    name: monster.name,
    size: monster.size,
    type: monster.type,
    alignment: monster.alignment,
    armorClass: Array.isArray(monster.armor_class)
      ? monster.armor_class[0]?.value
      : monster.armor_class,
    hitPoints: monster.hit_points,
    hitDice: monster.hit_dice,
    speed: monster.speed,
    challengeRating: monster.challenge_rating,
    proficiencyBonus: monster.proficiency_bonus,
    xp: monster.xp,
    abilities: {
      str: monster.strength,
      dex: monster.dexterity,
      con: monster.constitution,
      int: monster.intelligence,
      wis: monster.wisdom,
      cha: monster.charisma,
    },
    senses: monster.senses,
    damageVulnerabilities: monster.damage_vulnerabilities,
    damageResistances: monster.damage_resistances,
    damageImmunities: monster.damage_immunities,
    conditionImmunities: monster.condition_immunities?.map((c) => c.name),
    specialAbilities: monster.special_abilities?.map((a) => ({
      name: a.name,
      desc: a.desc,
    })),
    actions: monster.actions?.map((a) => ({
      name: a.name,
      desc: a.desc,
    })),
    legendaryActions: monster.legendary_actions?.map((a) => ({
      name: a.name,
      desc: a.desc,
    })),
  };

  monsterCache.set(index, result);

  return result;
};
