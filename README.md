# Our Story Backend

Backend server for the Dungeons & Dragons campaign manager application.

## Features

- Authentication & authorization
- Campaign/session management
- Character management
- Encounters & timeline system
- Homebrew monsters
- Real-time updates with Socket.IO
- Local AI DM Assistant powered by Ollama

### AI Tools

- Monster lookup
- Encounter difficulty calculation
- Dice rolling
- Timeline search
- Campaign/session memory

## Tech Stack

- Node.js
- Express
- SQLite
- Socket.IO
- Ollama (local AI)

## Setup

Install dependencies:

```bash
npm install
```

Create `.env`:

```env
PORT=3001
JWT_SECRET=your_secret
```

## Ollama Setup

```bash
ollama run preferred-model
```

Currently using:

```bash
ollama run llama3
```

## Start the server

```bash
node src/server.js
```
