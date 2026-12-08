
import app from "./app.js";

const PORT = process.env.PORT || 3000;

// Start the server
const server = app.listen(PORT, () => {
  console.log("--------------------------------------");
  console.log("COMPUTER LAB RESERVATION SYSTEM");
  console.log("--------------------------------------");
  console.log(`Server running at http://localhost:${PORT}`);
  console.log("Server status: ONLINE");
  console.log("--------------------------------------");
});

// Handle server errors
server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use.`);
  } else {
    console.error("Server error:", error);
  }
});
