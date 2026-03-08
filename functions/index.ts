/**
 * Firebase Cloud Functions entry point.
 *
 * The Express app from the server is wrapped as an HTTPS Cloud Function.
 * Routes are registered once at cold-start time.
 */
import * as functions from "firebase-functions/v2/https";
import express, { type Request, Response, NextFunction } from "express";
import helmet from "helmet";
import { registerRoutes } from "../server/routes";

const app = express();

app.use(helmet({
  contentSecurityPolicy: false, // Firebase Hosting handles headers
  crossOriginEmbedderPolicy: false,
}));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

// Error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status || err.statusCode || 500;
  const message = status === 500 ? "Ett internt serverfel uppstod" : (err.message || "Error");
  if (status >= 500) console.error(`Cloud Function error [${status}]:`, err);
  res.status(status).json({ message });
});

// Register all routes at module load (cold start)
const ready = registerRoutes(app);

export const api = functions.onRequest(
  { region: "europe-west1", memory: "512MiB" },
  async (req, res) => {
    await ready; // Ensure routes are registered
    app(req as any, res as any);
  }
);
