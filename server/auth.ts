import { getAuth } from "firebase-admin/auth";
import { Express, Request, Response, NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { storage } from "./storage";

// ─── Type augmentation ────────────────────────────────────────────────────────

declare global {
  namespace Express {
    interface User {
      id: string;    // Firebase UID
      email?: string;
      username?: string;
    }
  }
}

// ─── Rate limiting ────────────────────────────────────────────────────────────

export const registerRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "För många registreringsförsök. Försök igen om en timme." },
});

// ─── Firebase ID token verification middleware ────────────────────────────────

export async function verifyFirebaseToken(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Authentication required" });
  }

  const idToken = authHeader.split("Bearer ")[1];
  try {
    const decoded = await getAuth().verifyIdToken(idToken);
    req.user = {
      id: decoded.uid,
      email: decoded.email,
    };
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
  }
}

// ─── Auth routes ──────────────────────────────────────────────────────────────

export function setupAuth(app: Express) {
  /**
   * POST /api/register
   * Called after the client has created a Firebase Auth account.
   * Creates a user profile document in Firestore.
   */
  app.post("/api/register", registerRateLimit, verifyFirebaseToken, async (req, res) => {
    try {
      const { username, name } = req.body;
      const uid = req.user!.id;
      const email = req.user!.email ?? "";

      if (!username) {
        return res.status(400).json({ message: "Användarnamn krävs" });
      }

      // Check username uniqueness
      const existing = await storage.getUserByUsername(username);
      if (existing && existing.id !== uid) {
        return res.status(400).json({ message: "Användarnamnet är redan taget" });
      }

      // Create or update Firestore profile
      const user = await storage.createUser(uid, { username, email, name });
      res.status(201).json(user);
    } catch (err) {
      res.status(500).json({ message: "Kunde inte skapa användarprofil" });
    }
  });

  /**
   * GET /api/user
   * Returns the current user's Firestore profile.
   */
  app.get("/api/user", verifyFirebaseToken, async (req, res) => {
    try {
      const uid = req.user!.id;
      let user = await storage.getUser(uid);

      if (!user) {
        // Auto-create profile from Firebase Auth data if missing
        const firebaseUser = await getAuth().getUser(uid);
        user = await storage.createUser(uid, {
          username: firebaseUser.email?.split("@")[0] ?? uid,
          email: firebaseUser.email ?? "",
        });
      }

      res.json(user);
    } catch (err) {
      res.status(500).json({ message: "Kunde inte hämta användarprofil" });
    }
  });
}
