import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth } from "./auth";
import { SieParser } from "./services/sieParser";
import { TaxCalculator } from "./services/taxCalculator";
import { SruGenerator } from "./services/sruGenerator";
import { 
  insertCoOwnerSchema, 
  insertAdjustmentEntrySchema,
  insertSruMappingSchema,
  insertTaxRateSchema 
} from "@shared/schema";
import multer from "multer";

const upload = multer({ storage: multer.memoryStorage() });

// Middleware to require authentication
function requireAuth(req: any, res: any, next: any) {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ message: "Authentication required" });
  }
  next();
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Setup authentication routes
  setupAuth(app);

  // Projects
  app.get("/api/project", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      res.json(project);
    } catch (error) {
      res.status(500).json({ message: "Failed to get project" });
    }
  });

  app.patch("/api/project/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const project = await storage.updateProject(req.user!.id, id, req.body);
      res.json(project);
    } catch (error) {
      if (error instanceof Error && error.message.includes("access denied")) {
        res.status(404).json({ message: "Project not found" });
      } else {
        res.status(500).json({ message: "Failed to update project" });
      }
    }
  });

  // Co-owners
  app.get("/api/co-owners", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }
      const coOwners = await storage.getCoOwners(project.id);
      res.json(coOwners);
    } catch (error) {
      res.status(500).json({ message: "Failed to get co-owners" });
    }
  });

  app.post("/api/co-owners", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }

      const validated = insertCoOwnerSchema.parse({
        ...req.body,
        projectId: project.id
      });

      // Check if total ownership would exceed 100%
      const existingOwners = await storage.getCoOwners(project.id);
      const currentTotal = existingOwners.reduce((sum, owner) => sum + parseFloat(owner.ownershipPercentage), 0);
      const newTotal = currentTotal + validated.ownershipPercentage;

      if (newTotal > 100) {
        return res.status(400).json({ 
          message: `Total ownership would exceed 100% (currently ${currentTotal}%, adding ${validated.ownershipPercentage}%)` 
        });
      }

      const coOwner = await storage.createCoOwner(validated);
      res.json(coOwner);
    } catch (error) {
      if (error instanceof Error && error.name === 'ZodError') {
        res.status(400).json({ message: "Invalid input data", errors: error });
      } else {
        res.status(500).json({ message: "Failed to create co-owner" });
      }
    }
  });

  app.patch("/api/co-owners/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const coOwner = await storage.updateCoOwner(req.user!.id, id, req.body);
      res.json(coOwner);
    } catch (error) {
      if (error instanceof Error && error.message.includes("access denied")) {
        res.status(404).json({ message: "Co-owner not found" });
      } else {
        res.status(500).json({ message: "Failed to update co-owner" });
      }
    }
  });

  app.delete("/api/co-owners/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteCoOwner(req.user!.id, id);
      res.json({ success: true });
    } catch (error) {
      if (error instanceof Error && error.message.includes("access denied")) {
        res.status(404).json({ message: "Co-owner not found" });
      } else {
        res.status(500).json({ message: "Failed to delete co-owner" });
      }
    }
  });

  // SIE File upload
  app.post("/api/sie-upload", requireAuth, upload.single('sieFile'), async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }

      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const content = req.file.buffer.toString('utf-8');
      
      if (!SieParser.validateSie4Format(content)) {
        return res.status(400).json({ message: "Invalid SIE4 file format" });
      }

      const accounts = SieParser.parseSie4File(content);
      
      const sieFile = await storage.createSieFile({
        projectId: project.id,
        filename: req.file.originalname,
        content,
        accounts
      });

      res.json({ sieFile, accounts });
    } catch (error) {
      res.status(500).json({ message: "Failed to upload SIE file" });
    }
  });

  app.get("/api/sie-file", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }
      const sieFile = await storage.getSieFile(project.id);
      res.json(sieFile);
    } catch (error) {
      res.status(500).json({ message: "Failed to get SIE file" });
    }
  });

  // Adjustment entries
  app.get("/api/adjustments", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }
      const entries = await storage.getAdjustmentEntries(project.id);
      res.json(entries);
    } catch (error) {
      res.status(500).json({ message: "Failed to get adjustment entries" });
    }
  });

  app.post("/api/adjustments", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }

      const validated = insertAdjustmentEntrySchema.parse(req.body);

      const entry = await storage.createAdjustmentEntry({
        ...validated,
        projectId: project.id
      });
      res.json(entry);
    } catch (error) {
      if (error instanceof Error && error.name === 'ZodError') {
        console.error('Adjustment validation error:', error.message, 'Request body:', req.body);
        res.status(400).json({ message: "Invalid input data", errors: error.message });
      } else {
        console.error('Adjustment creation error:', error);
        res.status(500).json({ message: "Failed to create adjustment entry" });
      }
    }
  });

  app.delete("/api/adjustments/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteAdjustmentEntry(req.user!.id, id);
      res.json({ success: true });
    } catch (error) {
      if (error instanceof Error && error.message.includes("access denied")) {
        res.status(404).json({ message: "Adjustment entry not found" });
      } else {
        res.status(500).json({ message: "Failed to delete adjustment entry" });
      }
    }
  });

  // Processing
  app.post("/api/process", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }

      const sieFile = await storage.getSieFile(project.id);
      if (!sieFile) {
        return res.status(400).json({ message: "No SIE file found" });
      }

      const coOwners = await storage.getCoOwners(project.id);
      if (coOwners.length === 0) {
        return res.status(400).json({ message: "No co-owners found" });
      }

      const adjustments = await storage.getAdjustmentEntries(project.id);
      const taxRates = await storage.getTaxRates(project.taxYear);
      
      if (!taxRates) {
        return res.status(400).json({ message: `No tax rates found for year ${project.taxYear}` });
      }

      const accounts = sieFile.accounts as any[];
      const adjustmentData = adjustments.map(adj => ({
        accountNumber: adj.accountNumber,
        debit: parseFloat(adj.debit || '0'),
        credit: parseFloat(adj.credit || '0')
      }));

      const results = TaxCalculator.distributeResults(
        accounts,
        adjustmentData,
        coOwners,
        parseFloat(taxRates.stateLoanRate),
        parseFloat(taxRates.selfEmploymentTaxRate)
      );

      // Save results
      for (const result of results) {
        await storage.createProcessingResult(result);
      }

      res.json(results);
    } catch (error) {
      res.status(500).json({ message: "Failed to process data" });
    }
  });

  app.get("/api/results", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }
      const results = await storage.getProcessingResults(project.id);
      res.json(results);
    } catch (error) {
      res.status(500).json({ message: "Failed to get processing results" });
    }
  });

  // SRU Export
  app.get("/api/sru-export", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }

      const results = await storage.getProcessingResults(project.id);
      const coOwners = await storage.getCoOwners(project.id);
      const mappings = await storage.getSruMappings();

      if (results.length === 0) {
        return res.status(400).json({ message: "No processing results found. Run processing first." });
      }

      const sruContent = SruGenerator.generateSruFile(results, coOwners, mappings);
      
      res.setHeader('Content-Type', 'text/plain');
      res.setHeader('Content-Disposition', `attachment; filename="deklaration_${project.taxYear}.sru"`);
      res.send(sruContent);
    } catch (error) {
      res.status(500).json({ message: "Failed to generate SRU file" });
    }
  });

  // SRU Mappings
  app.get("/api/sru-mappings", async (req, res) => {
    try {
      const mappings = await storage.getSruMappings();
      res.json(mappings);
    } catch (error) {
      res.status(500).json({ message: "Failed to get SRU mappings" });
    }
  });

  app.patch("/api/sru-mappings/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const validated = insertSruMappingSchema.partial().parse(req.body);
      const mapping = await storage.updateSruMapping(id, validated);
      res.json(mapping);
    } catch (error) {
      res.status(500).json({ message: "Failed to update SRU mapping" });
    }
  });

  // Tax Rates
  app.get("/api/tax-rates/:year", async (req, res) => {
    try {
      const year = parseInt(req.params.year);
      const taxRates = await storage.getTaxRates(year);
      res.json(taxRates);
    } catch (error) {
      res.status(500).json({ message: "Failed to get tax rates" });
    }
  });

  app.post("/api/tax-rates", async (req, res) => {
    try {
      const validated = insertTaxRateSchema.parse(req.body);
      const taxRates = await storage.createTaxRates(validated);
      res.json(taxRates);
    } catch (error) {
      res.status(500).json({ message: "Failed to create tax rates" });
    }
  });

  app.patch("/api/tax-rates/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const validated = insertTaxRateSchema.partial().parse(req.body);
      const taxRates = await storage.updateTaxRates(id, validated);
      res.json(taxRates);
    } catch (error) {
      res.status(500).json({ message: "Failed to update tax rates" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
