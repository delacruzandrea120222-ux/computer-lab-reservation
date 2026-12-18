
import fs from "node:fs";
import path from "node:path";
import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";

// Log file location
const logDirectory = path.join(process.cwd(), "logs");
const logFile = path.join(logDirectory, "requests.log");

// Event emitter for completed requests
const requestEvents = new EventEmitter();

let pendingLogWrites = 0;

// Listen for completed request events
requestEvents.on("request-completed", (entry) => {
  const logEntry = JSON.stringify(entry) + "\n";

  pendingLogWrites++;

  // Create the logs directory and save the request log
  fs.promises
    .mkdir(logDirectory, { recursive: true })
    .then(() => {
      return fs.promises.appendFile(logFile, logEntry, "utf8");
    })
    .then(() => {
      // Request log saved successfully
    })
    .catch((error) => {
      console.error("Unable to save request log:", error.message);
    })
    .finally(() => {
      pendingLogWrites--;
    });
});

// Express request logging middleware
const requestLogger = (req, res, next) => {
  const requestId = randomUUID();
  const startTime = Date.now();

  req.requestId = requestId;

  res.on("finish", () => {
    requestEvents.emit("request-completed", {
      requestId,
      timestamp: new Date().toISOString(),
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      duration: Date.now() - startTime
    });
  });

  next();
};

export default requestLogger;
