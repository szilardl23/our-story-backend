import express from "express";

const createCharacterRoutes = ({ db, authMiddleware }) => {
  const router = express.Router();

  router.post("/character", authMiddleware, async (req, res) => {
    try {
      const {
        name,
        race,
        class: charClass,
        lvl,
        campaign,
        hp,
        str,
        dex,
        con,
        int,
        wis,
        cha,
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
        `INSERT INTO characters
      (name, race, character_class, lvl, campaign, hp, str, dex, con, int, wis, cha, user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          name,
          race,
          charClass,
          lvl,
          campaign,
          hp,
          str,
          dex,
          con,
          int,
          wis,
          cha,
          userId,
        ],
      );

      res.json({
        id: result.lastID,
        name,
        race,
        class: charClass,
        lvl,
        campaign,
        hp,
        str,
        dex,
        con,
        int,
        wis,
        cha,
        userId,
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
        lvl,
        campaign,
        hp,
        str,
        dex,
        con,
        int,
        wis,
        cha,
      } = req.body;

      const userId = req.user.id;

      const existing = await db.get("SELECT * FROM characters WHERE id = ?", [
        id,
      ]);

      if (!existing) {
        return res.status(404).json({ error: "Character not found" });
      }

      if (existing.user_id !== userId) {
        return res.status(403).json({ error: "Unauthorized" });
      }

      await db.run(
        `UPDATE characters SET
        name = ?,
        race = ?,
        character_class = ?,
        lvl = ?,
        campaign = ?,
        hp = ?,
        str = ?,
        dex = ?,
        con = ?,
        int = ?,
        wis = ?,
        cha = ?
      WHERE id = ?`,
        [
          name,
          race,
          charClass,
          lvl,
          campaign,
          hp,
          str,
          dex,
          con,
          int,
          wis,
          cha,
          id,
        ],
      );

      res.json({ message: "Character updated successfully" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update character" });
    }
  });

  router.get("/characters", async (req, res) => {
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

  return router;
};

export default createCharacterRoutes;
