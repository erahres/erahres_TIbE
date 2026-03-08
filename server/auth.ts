import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import rateLimit from "express-rate-limit";
import { storage } from "./storage";
import { User as SelectUser, PublicUser, insertUserSchema } from "@shared/schema";

declare global {
  namespace Express {
    interface User extends PublicUser {}
  }
}

const scryptAsync = promisify(scrypt);

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function comparePasswords(supplied: string, stored: string) {
  const [hashed, salt] = stored.split(".");
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

function sanitizeUser(user: SelectUser): PublicUser {
  const { password, ...publicUser } = user;
  return publicUser;
}

// Rate limiting: max 10 inloggningsförsök per 15 minuter per IP
const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "För många inloggningsförsök. Försök igen om 15 minuter." },
});

// Rate limiting: max 5 registreringar per timme per IP
const registerRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "För många registreringsförsök. Försök igen om en timme." },
});

// Rate limiting: max 5 lösenordsåterställningar per timme per IP
const passwordResetRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "För många återställningsförsök. Försök igen om en timme." },
});

// Rate limiting: max 20 token-verifieringar per timme per IP (mot brute-force)
const passwordResetVerifyRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "För många verifieringsförsök. Försök igen om en timme." },
});

export function setupAuth(app: Express) {
  const sessionSettings: session.SessionOptions = {
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    store: storage.sessionStore,
    cookie: {
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax', // CSRF protection
    }
  };

  app.set("trust proxy", 1);
  app.use(session(sessionSettings));
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        const user = await storage.getUserByUsername(username);
        if (!user || !(await comparePasswords(password, user.password))) {
          return done(null, false);
        } else {
          return done(null, user);
        }
      } catch (error) {
        return done(error);
      }
    }),
  );

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id: number, done) => {
    try {
      const user = await storage.getUser(id);
      if (user) {
        done(null, sanitizeUser(user));
      } else {
        done(null, false);
      }
    } catch (error) {
      done(error);
    }
  });

  app.post("/api/register", registerRateLimit, async (req, res, next) => {
    try {
      // Validate the request body
      const validatedData = insertUserSchema.parse(req.body);
      
      const existingUser = await storage.getUserByUsername(validatedData.username);
      if (existingUser) {
        return res.status(400).json({ message: "Username already exists" });
      }

      const user = await storage.createUser({
        ...validatedData,
        password: await hashPassword(validatedData.password),
      });

      // Regenerate session for security
      req.session.regenerate((err) => {
        if (err) return next(err);
        
        req.login(sanitizeUser(user), (err) => {
          if (err) return next(err);
          res.status(201).json(req.user);
        });
      });
    } catch (error) {
      res.status(400).json({ message: error instanceof Error ? error.message : "Registration failed" });
    }
  });

  app.post("/api/login", loginRateLimit, (req, res, next) => {
    // Regenerate session for security
    req.session.regenerate((err) => {
      if (err) return next(err);
      
      passport.authenticate("local", (err, user) => {
        if (err) return next(err);
        if (!user) return res.status(401).json({ message: "Invalid credentials" });
        
        req.login(sanitizeUser(user), (err) => {
          if (err) return next(err);
          res.status(200).json(req.user);
        });
      })(req, res, next);
    });
  });

  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      
      // Destroy the session completely
      req.session.destroy((err) => {
        if (err) return next(err);
        res.clearCookie('connect.sid'); // Clear the session cookie
        res.sendStatus(200);
      });
    });
  });

  app.get("/api/user", (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    res.json(req.user);
  });

  // Password Reset Routes
  app.post("/api/password-reset/request", passwordResetRateLimit, async (req, res) => {
    try {
      const { username } = req.body;
      
      if (!username) {
        return res.status(400).json({ message: "Username required" });
      }

      const user = await storage.getUserByUsername(username);
      
      // Don't reveal if user exists (security best practice)
      if (!user) {
        return res.json({ message: "If an account exists, a reset link will be provided" });
      }

      // Generate secure token (64 characters)
      const token = randomBytes(32).toString("hex");
      
      // Token expires in 1 hour
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      
      await storage.createPasswordResetToken(user.id, token, expiresAt);
      
      // Log token for development purposes only (remove in production)
      if (process.env.NODE_ENV === 'development') {
        console.log(`Password reset token for ${user.username}: ${token}`);
        console.log(`Reset URL: /reset-password?token=${token}`);
      }
      
      // In production, send an email with the token
      // Never return the token in the response
      res.json({ 
        message: "If an account exists, a password reset link has been sent",
        // NOTE: In production, integrate with email service to send reset link
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to process password reset request" });
    }
  });

  app.post("/api/password-reset/verify", passwordResetVerifyRateLimit, async (req, res) => {
    try {
      const { token } = req.body;
      
      if (!token) {
        return res.status(400).json({ message: "Token required" });
      }

      const resetToken = await storage.getPasswordResetToken(token);
      
      if (!resetToken) {
        return res.status(400).json({ message: "Invalid token" });
      }

      if (resetToken.used) {
        return res.status(400).json({ message: "Token already used" });
      }

      if (new Date() > resetToken.expiresAt) {
        return res.status(400).json({ message: "Token expired" });
      }

      res.json({ valid: true });
    } catch (error) {
      res.status(500).json({ message: "Failed to verify token" });
    }
  });

  app.post("/api/password-reset/reset", async (req, res) => {
    try {
      const { token, newPassword } = req.body;
      
      if (!token || !newPassword) {
        return res.status(400).json({ message: "Token and new password required" });
      }

      if (newPassword.length < 8) {
        return res.status(400).json({ message: "Lösenordet måste vara minst 8 tecken" });
      }

      const resetToken = await storage.getPasswordResetToken(token);
      
      if (!resetToken) {
        return res.status(400).json({ message: "Invalid token" });
      }

      if (resetToken.used) {
        return res.status(400).json({ message: "Token already used" });
      }

      if (new Date() > resetToken.expiresAt) {
        return res.status(400).json({ message: "Token expired" });
      }

      // Get the user
      const user = await storage.getUser(resetToken.userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Hash new password and update user
      const hashedPassword = await hashPassword(newPassword);
      await storage.updateUser(user.id, { password: hashedPassword });

      // Mark token as used
      await storage.markTokenAsUsed(resetToken.id);

      res.json({ message: "Password successfully reset" });
    } catch (error) {
      console.error("Password reset error:", error);
      res.status(500).json({ message: "Failed to reset password" });
    }
  });
}