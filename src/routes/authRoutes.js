import express from "express";

import bcrypt from "bcrypt";

import jwt from "jsonwebtoken";

const createAuthRoutes = ({ db, authMiddleware }) => {
  const router = express.Router();

  router.post("/register", async (req, res) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ error: "Missing fields" });
      }

      const existing = await db.get("SELECT * FROM users WHERE username = ?", [
        username,
      ]);

      if (existing) {
        return res.status(400).json({ error: "Username already exists" });
      }

      const hashedPassword = await bcrypt.hash(password, 10);

      const result = await db.run(
        "INSERT INTO users (username, password) VALUES (?, ?)",
        [username, hashedPassword],
      );

      res.json({ id: result.lastID, username });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Register failed" });
    }
  });

  router.post("/login", async (req, res) => {
    try {
      const { username, password } = req.body;

      const user = await db.get("SELECT * FROM users WHERE username = ?", [
        username,
      ]);

      if (!user) {
        return res.status(401).json({ error: "Invalid credentials" });
      }

      const isMatch = await bcrypt.compare(password, user.password);

      if (!isMatch) {
        return res.status(401).json({ error: "Invalid credentials" });
      }

      const token = jwt.sign(
        { id: user.id, username: user.username },
        process.env.JWT_SECRET_KEY,
        { expiresIn: "24h" },
      );

      res.json({
        token,
        username: user.username,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Login failed" });
    }
  });

  router.get("/users", async (req, res) => {
    try {
      const users = await db.all("SELECT id, username FROM users");

      res.json(users);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch users" });
    }
  });

  router.get("/profile", authMiddleware, (req, res) => {
    res.json({
      message: "Protected data",
      user: req.user,
    });
  });

  return router;
};

export default createAuthRoutes;
