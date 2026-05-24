import express from "express";

const createCharacterRoutes = ({ db, authMiddleware }) => {
  const router = express.Router();

  router.post("/character", authMiddleware, async (req, res) => {
    try {
      const {
        name,
        race,
        class: charClass,
        background,
        alignment,
        lvl,
        campaign,
        hp,
        maxHP,
        str,
        dex,
        con,
        int,
        wis,
        cha,
        skills,
        savingThrows,
        personality,
        equipment,
        equipmentItems,
        spells,
        spellcastingClass,
        spellcastingAbility,
        spellSaveDC,
        spellAttackBonus,
      } = req.body;

      const userId = req.user.id;

      if (
        !name ||
        !race ||
        !charClass ||
        lvl == null ||
        hp == null ||
        str == null ||
        dex == null ||
        con == null ||
        int == null ||
        wis == null ||
        cha == null
      ) {
        return res.status(400).json({ error: "All fields required" });
      }

      const result = await db.run(
        `
        INSERT INTO characters
        (
          name,
          race,
          character_class,
          background,
          alignment,
          lvl,
          campaign,
          hp,
          max_hp,
          str,
          dex,
          con,
          int,
          wis,
          cha,
          skills,
          saving_throws,
          personality,
          equipment,
          equipment_items,
          spells,
          user_id,
          spellcasting_class,
          spellcasting_ability,
          spell_save_dc,
          spell_attack_bonus
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          name,
          race,
          charClass,
          background,
          alignment,
          lvl,
          campaign,
          hp,
          maxHP,
          str,
          dex,
          con,
          int,
          wis,
          cha,
          skills,
          savingThrows,
          personality,
          equipment,
          equipmentItems,
          spells,
          userId,
          spellcastingClass,
          spellcastingAbility,
          spellSaveDC,
          spellAttackBonus,
        ],
      );

      res.json({
        id: result.lastID,
        name,
        race,
        class: charClass,
        background,
        alignment,
        lvl,
        campaign,
        hp,
        maxHP,
        str,
        dex,
        con,
        int,
        wis,
        cha,
        skills,
        savingThrows,
        personality,
        equipment,
        equipmentItems,
        spells,
        userId,
        spellcastingClass,
        spellcastingAbility,
        spellSaveDC,
        spellAttackBonus,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to save character" });
    }
  });

  router.put("/character/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;

      const {
        name,
        race,
        class: charClass,
        background,
        alignment,
        lvl,
        campaign,
        hp,
        maxHP,
        str,
        dex,
        con,
        int,
        wis,
        cha,
        skills,
        savingThrows,
        personality,
        equipment,
        equipmentItems,
        spells,
        spellcastingClass,
        spellcastingAbility,
        spellSaveDC,
        spellAttackBonus,
      } = req.body;

      const userId = req.user.id;

      const existing = await db.get("SELECT * FROM characters WHERE id = ?", [
        id,
      ]);

      if (!existing) {
        return res.status(404).json({ error: "Character not found" });
      }

      if (existing.user_id !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(
        `
        UPDATE characters SET
          name = ?,
          race = ?,
          character_class = ?,
          background = ?,
          alignment = ?,
          lvl = ?,
          campaign = ?,
          hp = ?,
          max_hp = ?,
          str = ?,
          dex = ?,
          con = ?,
          int = ?,
          wis = ?,
          cha = ?,
          skills = ?,
          saving_throws = ?,
          personality = ?,
          equipment = ?,
          equipment_items = ?,
          spells = ?,
          spellcasting_class = ?,
          spellcasting_ability = ?,
          spell_save_dc = ?,
          spell_attack_bonus = ?
        WHERE id = ?`,
        [
          name,
          race,
          charClass,
          background,
          alignment,
          lvl,
          campaign,
          hp,
          maxHP,
          str,
          dex,
          con,
          int,
          wis,
          cha,
          skills,
          savingThrows,
          personality,
          equipment,
          equipmentItems,
          spells,
          spellcastingClass,
          spellcastingAbility,
          spellSaveDC,
          spellAttackBonus,
          id,
        ],
      );

      res.json({ message: "Character updated successfully" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update character" });
    }
  });

  router.get("/characters", authMiddleware, async (req, res) => {
    const rows = await db.all("SELECT * FROM characters");

    res.json(rows);
  });

  router.get("/my-characters", authMiddleware, async (req, res) => {
    const userId = req.user.id;

    const rows = await db.all("SELECT * FROM characters WHERE user_id = ?", [
      userId,
    ]);

    res.json(rows);
  });

  router.get("/character/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;

      const character = await db.get("SELECT * FROM characters WHERE id = ?", [
        id,
      ]);

      if (!character) {
        return res.status(404).json({ error: "Character not found" });
      }

      res.json(character);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch character" });
    }
  });

  router.get("/character/:id/campaigns", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;

      const campaigns = await db.all(
        `
        SELECT 
          c.id,
          c.name
        FROM campaigns c
        JOIN campaign_characters cc
          ON cc.campaign_id = c.id
        WHERE cc.character_id = ?
        ORDER BY c.name ASC`,
        [id],
      );

      res.json(campaigns);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch campaigns " });
    }
  });

  router.get("/party-characters", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;

      const rows = await db.all(
        `
        SELECT DISTINCT
          ch.*,
          c.id AS campaign_id,
          c.name AS campaign_name
        FROM characters my_ch
        JOIN campaign_characters my_cc
          ON my_cc.character_id = my_ch.id
        JOIN campaigns c
          ON c.id = my_cc.campaign_id
        JOIN campaign_characters party_cc
          ON party_cc.campaign_id = c.id
        JOIN characters ch
          ON ch.id = party_cc.character_id
        WHERE my_ch.user_id = ?
          AND ch.user_id != ?
        ORDER BY c.name ASC, ch.name ASC`,
        [userId, userId],
      );

      res.json(rows);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch party characters" });
    }
  });

  router.delete("/character/:id", authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const existing = await db.get(`SELECT * FROM characters WHERE id = ?`, [
        id,
      ]);

      if (!existing) {
        return res.status(404).json({ error: "Character not found" });
      }

      if (existing.user_id !== userId) {
        return res.status(403).json({ error: "Not allowed" });
      }

      await db.run(`DELETE FROM campaign_characters WHERE character_id = ?`, [
        id,
      ]);

      await db.run(`DELETE FROM characters WHERE id = ?`, [id]);

      res.json({ message: "Character deleted successfully" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete character" });
    }
  });

  return router;
};

export default createCharacterRoutes;
