import express from "express";

const createHomebrewRoutes = ({ db, authMiddleware }) => {
  const router = express.Router();

  router.post("/homebrew/monsters", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const monster = req.body;

      if (!monster.name?.trim()) {
        return res.status(400).json({ error: "Monster name is required" });
      }

      const result = await db.run(
        `
        INSERT INTO homebrew_monsters
        (user_id, name, monster_data)
        VALUES (?, ?, ?)`,
        [userId, monster.name.trim(), JSON.stringify(monster)],
      );

      const createdMonster = await db.get(
        `
        SELECT *
        FROM homebrew_monsters
        WHERE id = ?`,
        [result.lastID],
      );

      res.json({
        id: createdMonster.id,
        name: createdMonster.name,
        ...JSON.parse(createdMonster.monster_data),
        createdAt: createdMonster.created_at,
        updatedAt: createdMonster.updated_at,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to create homebrew monster" });
    }
  });

  router.put("/homebrew/monsters/:id", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const monster = req.body;

      if (!monster.name?.trim()) {
        return res.status(400).json({ error: "Monster name is required" });
      }

      const existingMonster = await db.get(
        `
        SELECT *
        FROM homebrew_monsters
        WHERE id = ?
        AND user_id = ?`,
        [id, userId],
      );

      if (!existingMonster) {
        return res.status(404).json({ error: "Monster not found" });
      }

      await db.run(
        `
        UPDATE homebrew_monsters
        SET
          name = ?,
          monster_data = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        AND user_id = ?`,
        [monster.name.trim(), JSON.stringify(monster), id, userId],
      );

      const updatedMonster = await db.get(
        `
        SELECT *
        FROM homebrew_monsters
        WHERE id = ?`,
        [id],
      );

      res.json({
        id: updatedMonster.id,
        name: updatedMonster.name,
        ...JSON.parse(updatedMonster.monster_data),
        createdAt: updatedMonster.created_at,
        updatedAt: updatedMonster.updated_at,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to updated homebrew monster" });
    }
  });

  router.get("/homebrew/monsters", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;

      const monsters = await db.all(
        `
        SELECT *
        FROM homebrew_monsters
        WHERE user_id = ?
        ORDER BY created_at DESC`,
        [userId],
      );

      res.json(
        monsters.map((monster) => ({
          id: monster.id,
          name: monster.name,
          ...JSON.parse(monster.monster_data),
          createdAt: monster.created_at,
          updatedAt: monster.updated_at,
        })),
      );
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch homebrew monsters" });
    }
  });

  router.delete("/homebrew/monsters/:id", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const { id } = req.params;

      const existingMonster = await db.get(
        `
        SELECT *
        FROM homebrew_monsters
        WHERE id = ?
        AND user_id = ?`,
        [id, userId],
      );

      if (!existingMonster) {
        return res.status(404).json({ error: "Monster not found" });
      }

      await db.run(
        `DELETE FROM homebrew_monsters 
         WHERE id = ?
         AND user_id = ?`,
        [id, userId],
      );

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete homebrew monster" });
    }
  });

  router.post("/homebrew/spells", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const spell = req.body;

      if (!spell.name?.trim()) {
        return res.status(400).json({ error: "Spell name is required" });
      }

      const result = await db.run(
        `
        INSERT INTO homebrew_spells
        (user_id, name, spell_data)
        VALUES (?, ?, ?)`,
        [userId, spell.name.trim(), JSON.stringify(spell)],
      );

      const createdSpell = await db.get(
        `SELECT * 
        FROM homebrew_spells
        WHERE id = ?`,
        [result.lastID],
      );

      res.json({
        id: createdSpell.id,
        name: createdSpell.name,
        ...JSON.parse(createdSpell.spell_data),
        createdAt: createdSpell.created_at,
        updatedAt: createdSpell.updated_at,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to create homebrew spell" });
    }
  });

  router.put("/homebrew/spells/:id", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const spell = req.body;

      if (!spell.name?.trim()) {
        return res.status(400).json({ error: "Spell name is required" });
      }

      const existingSpell = await db.get(
        `
        SELECT *
        FROM homebrew_spells
        WHERE id = ?
        AND user_id = ?`,
        [id, userId],
      );

      if (!existingSpell) {
        return res.status(404).json({ error: "Spell not found" });
      }

      await db.run(
        `
        UPDATE homebrew_spells
        SET
          name = ?,
          spell_data = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        AND user_id = ?`,
        [spell.name.trim(), JSON.stringify(spell), id, userId],
      );

      const updatedSpell = await db.get(
        `
        SELECT *
        FROM homebrew_spells
        WHERE id = ?`,
        [id],
      );

      res.json({
        id: updatedSpell.id,
        name: updatedSpell.name,
        ...JSON.parse(updatedSpell.spell_data),
        createdAt: updatedSpell.created_at,
        updatedAt: updatedSpell.updated_at,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update homebrew spell" });
    }
  });

  router.get("/homebrew/spells", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;

      const spells = await db.all(
        `
        SELECT *
        FROM homebrew_spells
        WHERE user_id = ?
        ORDER BY created_at DESC`,
        [userId],
      );

      res.json(
        spells.map((spell) => ({
          id: spell.id,
          name: spell.name,
          ...JSON.parse(spell.spell_data),
          createdAt: spell.created_at,
          updatedAt: spell.updated_at,
        })),
      );
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch homebrew spells" });
    }
  });

  router.delete("/homebrew/spells/:id", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const { id } = req.params;

      const existingSpell = await db.get(
        `
        SELECT *
        FROM homebrew_spells
        WHERE id = ?
        AND user_id = ?`,
        [id, userId],
      );

      if (!existingSpell) {
        return res.status(404).json({ error: "Spell not found" });
      }

      await db.run(
        `
        DELETE FROM homebrew_spells
        WHERE id = ?
        AND user_id = ?`,
        [id, userId],
      );

      res.json({ succes: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete homebrew spell" });
    }
  });

  router.post("/homebrew/equipment", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const equipment = req.body;

      if (!equipment.name?.trim()) {
        return res.status(400).json({ error: "Equipment name is required" });
      }

      const result = await db.run(
        `
        INSERT INTO homebrew_equipment
        (user_id, name, equipment_data)
        VALUES (?, ?, ?)`,
        [userId, equipment.name.trim(), JSON.stringify(equipment)],
      );

      const createdEquipment = await db.get(
        `
        SELECT *
        FROM homebrew_equipment
        WHERE id = ?`,
        [result.lastID],
      );

      res.json({
        id: createdEquipment.id,
        name: createdEquipment.name,
        ...JSON.parse(createdEquipment.equipment_data),
        createdAt: createdEquipment.created_at,
        updatedAt: createdEquipment.updated_at,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to create homebrew equipment" });
    }
  });

  router.put("/homebrew/equipment/:id", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const equipment = req.body;

      if (!equipment) {
        return res.status(400).json({ error: "Equipment name is required" });
      }

      const existingEquipment = await db.get(
        `
        SELECT *
        FROM homebrew_equipment
        WHERE id = ?
        AND user_id = ?`,
        [id, userId],
      );

      if (!existingEquipment) {
        return res.status(404).json({ error: "Equipment not found" });
      }

      await db.run(
        `
        UPDATE homebrew_equipment
        SET 
          name = ?,
          equipment_data = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        AND user_id = ?`,
        [equipment.name.trim(), JSON.stringify(equipment), id, userId],
      );

      const updatedEquipment = await db.get(
        `
        SELECT *
        FROM homebrew_equipment
        WHERE id = ?`,
        [id],
      );

      res.json({
        id: updatedEquipment.id,
        name: updatedEquipment.name,
        ...JSON.parse(updatedEquipment.equipment_data),
        createdAt: updatedEquipment.created_at,
        updatedAt: updatedEquipment.updated_at,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update homebrew equipment" });
    }
  });

  router.get("/homebrew/equipment", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;

      const equipment = await db.all(
        `
        SELECT * 
        FROM homebrew_equipment
        WHERE user_id = ?
        ORDER BY created_at DESC`,
        [userId],
      );

      res.json(
        equipment.map((item) => ({
          id: item.id,
          name: item.name,
          ...JSON.parse(item.equipment_data),
          createdAt: item.created_at,
          updatedAt: item.updated_at,
        })),
      );
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch homebrew equipment" });
    }
  });

  router.delete("/homebrew/equipment/:id", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.id;
      const { id } = req.params;

      const existingEquipment = await db.get(
        `
        SELECT *
        FROM homebrew_equipment
        WHERE id = ?
        AND user_id = ?`,
        [id, userId],
      );

      if (!existingEquipment) {
        return res.status(404).json({ error: "Equipment not found" });
      }

      await db.run(
        `
        DELETE FROM homebrew_equipment
        WHERE id = ?
        AND user_id = ?`,
        [id, userId],
      );

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete homebrew equipment" });
    }
  });

  return router;
};

export default createHomebrewRoutes;
