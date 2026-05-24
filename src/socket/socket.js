const setupSocket = (io) => {
  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join-session", (sessionId) => {
      socket.join(`session-${sessionId}`);
    });

    socket.on(
      "map-token-dragging",
      ({ sessionId, mapId, tokenId, x, y, exploredCells = [] }) => {
        socket.to(`session-${sessionId}`).emit("map-token-dragging", {
          mapId,
          tokenId,
          x,
          y,
          exploredCells,
        });
      },
    );

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });
};

export default setupSocket;
