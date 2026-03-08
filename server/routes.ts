import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth } from "./auth";
import { SieParser } from "./services/sieParser";
import { TaxCalculator } from "./services/taxCalculator";
import { SruGenerator } from "./services/sruGenerator";
import { getAiAdvisor, type AiChatMessage } from "./services/aiAdvisor";
import {
  insertCoOwnerSchema,
  insertAdjustmentEntrySchema,
  insertSruMappingSchema,
  insertTaxRateSchema,
  type Account
} from "@shared/schema";
import multer from "multer";
import { parse } from "csv-parse/sync";
import * as iconv from "iconv-lite";
import * as XLSX from "xlsx";
import rateLimit from "express-rate-limit";

const aiRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  message: { message: "För många AI-förfrågningar. Försök igen om en minut." },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit for SIE files
});
const csvUpload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['.csv', '.xlsx', '.xls'];
    const ext = file.originalname.toLowerCase().substring(file.originalname.lastIndexOf('.'));
    if (allowedTypes.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV and Excel files (.csv, .xlsx, .xls) are allowed'));
    }
  }
});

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

      // Check if total ownership would exceed 100% for each year
      const existingOwners = await storage.getCoOwners(project.id);
      const years = Object.keys(validated.ownershipYears);
      
      for (const year of years) {
        const currentTotal = existingOwners.reduce((sum, owner) => {
          const ownerYears = owner.ownershipYears as Record<string, number>;
          return sum + (ownerYears[year] || 0);
        }, 0);
        const newTotal = currentTotal + validated.ownershipYears[year];

        if (newTotal > 100) {
          return res.status(400).json({ 
            message: `Total ownership for ${year} would exceed 100% (currently ${currentTotal.toFixed(2)}%, adding ${validated.ownershipYears[year]}%)` 
          });
        }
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
      
      // Validate ownershipYears if being updated
      // Note: Frontend always sends the complete ownershipYears object (all years)
      // Check if ownershipYears key exists in request (even if null/undefined)
      if ('ownershipYears' in req.body) {
        // Reject null or undefined values
        if (req.body.ownershipYears === null || req.body.ownershipYears === undefined) {
          return res.status(400).json({ 
            message: "ownershipYears cannot be null or undefined. Omit the field or provide a valid object." 
          });
        }
        
        // Reject non-object values
        if (typeof req.body.ownershipYears !== 'object' || Array.isArray(req.body.ownershipYears)) {
          return res.status(400).json({ 
            message: "ownershipYears must be an object with year keys and percentage values." 
          });
        }
        const partialOwnershipYears = req.body.ownershipYears as Record<string, number>;
        
        // Skip validation if empty object (no actual changes)
        if (Object.keys(partialOwnershipYears).length === 0) {
          // Empty object means no changes, skip to update
          const coOwner = await storage.updateCoOwner(req.user!.id, id, req.body);
          return res.json(coOwner);
        }
        
        // Validate individual values are numeric and within 0-100 range
        for (const [year, value] of Object.entries(partialOwnershipYears)) {
          // Ensure value is a finite number (rejects NaN, Infinity, -Infinity, and non-numbers)
          if (typeof value !== 'number' || !Number.isFinite(value)) {
            return res.status(400).json({ 
              message: `Invalid ownership value for ${year}: ${value}. Must be a finite number.` 
            });
          }
          
          // Ensure value is within valid range
          if (value < 0 || value > 100) {
            return res.status(400).json({ 
              message: `Invalid ownership value for ${year}: ${value}%. Must be between 0 and 100.` 
            });
          }
        }
        
        // Get current owner to merge ownership years
        const project = await storage.getCurrentProject(req.user!.id);
        if (!project) {
          return res.status(404).json({ message: "No project found" });
        }
        
        const allOwners = await storage.getCoOwners(project.id);
        const ownerToUpdate = allOwners.find(o => o.id === id);
        
        if (!ownerToUpdate) {
          return res.status(404).json({ message: "Co-owner not found" });
        }
        
        // Merge partial update with existing ownership years for validation
        const currentOwnershipYears = ownerToUpdate.ownershipYears as Record<string, number>;
        const mergedOwnershipYears = {
          ...currentOwnershipYears,
          ...partialOwnershipYears
        };
        
        // Validate that totals don't exceed 100% (but allow under-allocation)
        // Check all years in the merged data
        const allYears = new Set(Object.keys(mergedOwnershipYears));
        
        for (const year of allYears) {
          const totalWithoutThisOwner = allOwners
            .filter(o => o.id !== id)
            .reduce((sum, owner) => {
              const years = owner.ownershipYears as Record<string, number>;
              return sum + (years[year] || 0);
            }, 0);
          
          const newValue = mergedOwnershipYears[year] || 0;
          const newTotal = totalWithoutThisOwner + newValue;
          
          // Prevent over-allocation but allow under-allocation
          if (newTotal > 100.01) {
            return res.status(400).json({ 
              message: `Total ownership for ${year} would be ${newTotal.toFixed(2)}%. Cannot exceed 100%. Tip: Decrease other owners first, then increase this one.` 
            });
          }
        }
      }
      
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

  // CSV import for co-owners
  app.post("/api/co-owners/import-csv", requireAuth, csvUpload.single('csvFile'), async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }

      if (!req.file) {
        return res.status(400).json({ 
          success: false, 
          message: "No file uploaded" 
        });
      }

      // Detect file type and parse accordingly
      const fileName = req.file.originalname.toLowerCase();
      const isExcel = fileName.endsWith('.xlsx') || fileName.endsWith('.xls');
      let records: any[];
      
      try {
        if (isExcel) {
          // Parse Excel file
          const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          records = XLSX.utils.sheet_to_json(worksheet, { 
            raw: false, // Get formatted strings (preserves Excel formatting)
            defval: '' // Default value for empty cells
          });
        } else {
          // Parse CSV file
          const csvContent = req.file.buffer.toString('utf-8');
          records = parse(csvContent, {
            columns: true,
            skip_empty_lines: true,
            trim: true,
            bom: true // Handle BOM for UTF-8 files
          });
        }
      } catch (parseError) {
        return res.status(400).json({
          success: false,
          message: `Invalid file format. Please check the file structure. Error: ${parseError instanceof Error ? parseError.message : 'Unknown error'}`
        });
      }

      if (records.length === 0) {
        return res.status(400).json({
          success: false,
          message: "File is empty or has no valid data rows."
        });
      }

      // Debug: Log parsed data
      console.log('Parsed records count:', records.length);
      console.log('First record:', records[0]);
      
      // Expected headers: namn, personnummer, and year columns (2024, 2023, etc.)
      const csvHeaders = Object.keys(records[0]);
      console.log('Detected headers:', csvHeaders);
      const nameCol = csvHeaders.find(h => h.toLowerCase().includes('namn'));
      const personalNumberCol = csvHeaders.find(h => h.toLowerCase().includes('personnummer'));
      
      // Check for required basic columns
      if (!nameCol || !personalNumberCol) {
        return res.status(400).json({
          success: false,
          message: `Missing required columns: namn and personnummer are required`
        });
      }

      // Find year columns (numeric columns like "2024", "2023", etc.)
      const yearColumns = csvHeaders.filter(h => /^\d{4}$/.test(h.trim()));
      
      // Backward compatibility: check for single "ägarandel" column
      const legacyOwnershipCol = csvHeaders.find(h => h.toLowerCase().includes('ägarandel'));
      
      if (yearColumns.length === 0 && !legacyOwnershipCol) {
        return res.status(400).json({
          success: false,
          message: `No ownership data found. Include either year columns (2024, 2023, etc.) or "ägarandel" column`
        });
      }

      const errors: string[] = [];
      const validCoOwners: any[] = [];
      const ownershipTotalsByYear: Record<string, number> = {};

      // Validate each record
      for (let i = 0; i < records.length; i++) {
        const row = records[i];
        const rowNum = i + 2; // +2 because of header row and 0-based index

        const name = row[nameCol!]?.trim();
        let personalNumber = row[personalNumberCol!]?.trim();

        // Validate name
        if (!name) {
          errors.push(`Row ${rowNum}: Name is required`);
          continue;
        }

        // Normalize personal number: add hyphen if missing (Excel removes it)
        if (personalNumber) {
          // Remove any existing hyphens first
          const cleanNumber = personalNumber.replace(/-/g, '');
          
          // Validate it's only digits
          if (!/^\d+$/.test(cleanNumber)) {
            errors.push(`Row ${rowNum}: Personal number must contain only digits`);
            continue;
          }
          
          // Add hyphen at correct position based on length
          if (cleanNumber.length === 12) {
            // Swedish format: YYYYMMDD-XXXX
            personalNumber = cleanNumber.slice(0, 8) + '-' + cleanNumber.slice(8);
          } else if (cleanNumber.length === 10) {
            // International format: XXXXXX-XXXX
            personalNumber = cleanNumber.slice(0, 6) + '-' + cleanNumber.slice(6);
          } else {
            errors.push(`Row ${rowNum}: Personal number must be 10 or 12 digits (got ${cleanNumber.length})`);
            continue;
          }
        } else {
          errors.push(`Row ${rowNum}: Personal number is required`);
          continue;
        }

        // Parse ownership years
        const ownershipYears: Record<string, number> = {};
        
        if (yearColumns.length > 0) {
          // Multi-year format
          for (const yearCol of yearColumns) {
            const ownershipStr = row[yearCol]?.toString().trim();
            if (ownershipStr && ownershipStr !== '') {
              // Remove % sign and convert comma to dot
              const cleanStr = ownershipStr.replace('%', '').replace(',', '.');
              const ownership = parseFloat(cleanStr);
              if (isNaN(ownership) || ownership < 0 || ownership > 100) {
                errors.push(`Row ${rowNum}, Year ${yearCol}: Invalid ownership percentage. Must be between 0 and 100`);
                continue;
              }
              ownershipYears[yearCol] = ownership;
              ownershipTotalsByYear[yearCol] = (ownershipTotalsByYear[yearCol] || 0) + ownership;
            }
          }
        } else if (legacyOwnershipCol) {
          // Legacy single-year format - use project's tax year
          const ownershipStr = row[legacyOwnershipCol]?.toString().trim();
          // Remove % sign and convert comma to dot
          const cleanStr = ownershipStr?.replace('%', '').replace(',', '.') || '0';
          const ownership = parseFloat(cleanStr);
          if (isNaN(ownership) || ownership < 0 || ownership > 100) {
            errors.push(`Row ${rowNum}: Invalid ownership percentage. Must be between 0 and 100`);
            continue;
          }
          const yearKey = project.taxYear.toString();
          ownershipYears[yearKey] = ownership;
          ownershipTotalsByYear[yearKey] = (ownershipTotalsByYear[yearKey] || 0) + ownership;
        }

        if (Object.keys(ownershipYears).length === 0) {
          errors.push(`Row ${rowNum}: No ownership data found`);
          continue;
        }

        validCoOwners.push({
          name,
          personalNumber,
          ownershipYears,
          projectId: project.id
        });
      }

      // Note: We allow totals > 100% to support incremental updates
      
      if (errors.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Validation errors found",
          errors
        });
      }

      // Get existing co-owners to merge/update
      const existingOwners = await storage.getCoOwners(project.id);
      const existingByPersonalNumber = new Map(
        existingOwners.map(owner => [owner.personalNumber, owner])
      );

      // Import/update co-owners
      let importedCount = 0;
      let updatedCount = 0;
      
      for (const coOwnerData of validCoOwners) {
        try {
          const existing = existingByPersonalNumber.get(coOwnerData.personalNumber);
          
          if (existing) {
            // Update existing co-owner: merge ownership years
            const mergedYears = { 
              ...(existing.ownershipYears as Record<string, number>),
              ...coOwnerData.ownershipYears 
            };
            
            await storage.updateCoOwner(req.user!.id, existing.id, {
              name: coOwnerData.name, // Update name in case it changed
              ownershipYears: mergedYears
            });
            updatedCount++;
          } else {
            // Create new co-owner
            await storage.createCoOwner(coOwnerData);
            importedCount++;
          }
        } catch (error) {
          errors.push(`Failed to import ${coOwnerData.name}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      const totalProcessed = importedCount + updatedCount;
      let message = '';
      if (importedCount > 0 && updatedCount > 0) {
        message = `${importedCount} nya delägare skapade, ${updatedCount} befintliga uppdaterade`;
      } else if (importedCount > 0) {
        message = `${importedCount} nya delägare skapade`;
      } else if (updatedCount > 0) {
        message = `${updatedCount} delägare uppdaterade`;
      } else {
        message = 'Inga ändringar gjordes';
      }

      res.json({
        success: true,
        message,
        imported: totalProcessed,
        errors: errors.length > 0 ? errors : undefined
      });

    } catch (error) {
      console.error('CSV import error:', error);
      res.status(500).json({
        success: false,
        message: "Failed to import CSV file"
      });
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

      // Convert to UTF-8 and normalize (always store as UTF-8 for correct Swedish characters)
      let content: string = '';
      let buffer = req.file.buffer;
      
      // Strip BOM if present
      if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
        buffer = buffer.slice(3);
      }
      
      // Detect encoding from SIE file format declaration
      const rawContent = buffer.toString('ascii');
      const formatMatch = rawContent.match(/#FORMAT\s+(\w+)/);
      const declaredFormat = formatMatch ? formatMatch[1].toUpperCase() : null;
      
      console.log('SIE file declared format:', declaredFormat || 'none');
      
      // Map SIE FORMAT to encoding
      let encoding: string | null = null;
      if (declaredFormat === 'PC8') {
        encoding = 'cp850'; // IBM PC Code Page 850 (Nordic)
      } else if (declaredFormat === 'PC7') {
        encoding = 'cp437'; // IBM PC Code Page 437
      } else if (declaredFormat === 'MAC') {
        encoding = 'macintosh';
      }
      
      if (encoding && iconv.encodingExists(encoding)) {
        console.log(`Converting from ${encoding} (SIE format: ${declaredFormat}) to UTF-8`);
        content = iconv.decode(buffer, encoding);
      } else {
        // Try auto-detection
        try {
          // First try UTF-8
          content = buffer.toString('utf-8');
          // Validate UTF-8 by checking for replacement characters
          if (content.includes('�')) {
            throw new Error('Contains replacement characters, not valid UTF-8');
          }
          console.log('File is valid UTF-8');
        } catch (error) {
          console.log('Auto-detecting encoding from common Swedish formats');
          // Try common Swedish encodings
          const encodings = ['cp850', 'cp1252', 'iso-8859-1'];
          let converted = false;
          
          for (const enc of encodings) {
            try {
              if (iconv.encodingExists(enc)) {
                const decoded = iconv.decode(buffer, enc);
                // Check if result looks reasonable (no control characters except newlines/tabs)
                if (!/[\x00-\x08\x0B-\x0C\x0E-\x1F]/.test(decoded)) {
                  content = decoded;
                  console.log(`Successfully auto-detected and converted from ${enc} to UTF-8`);
                  converted = true;
                  break;
                }
              }
            } catch (e) {
              continue;
            }
          }
          
          if (!converted) {
            return res.status(400).json({ 
              message: "Kunde inte bestämma filens teckenkodning. Säkerställ att filen är i UTF-8, CP850 eller CP1252 format." 
            });
          }
        }
      }
      
      // Normalize line endings to LF
      content = content.replace(/\r\n?/g, '\n');
      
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

  // Re-parse SIE file with improved parser
  app.post("/api/sie-reparse", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }
      
      const updatedSieFile = await storage.reparseSieFile(project.id);
      if (!updatedSieFile) {
        return res.status(404).json({ message: "No SIE file found to reparse" });
      }

      const accounts = updatedSieFile.accounts as Account[];
      res.json({ 
        message: "SIE file successfully re-parsed", 
        accountCount: accounts.length,
        accounts 
      });
    } catch (error) {
      console.error('SIE reparse error:', error);
      res.status(500).json({ message: "Failed to re-parse SIE file" });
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
        projectId: project.id,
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

  // Account Overview
  app.get("/api/accounts-overview", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }
      const overview = await storage.getAccountsOverview(project.id);
      res.json(overview);
    } catch (error) {
      console.error('Accounts overview error:', error);
      res.status(500).json({ message: "Failed to get accounts overview" });
    }
  });

  // Batch Adjustments
  app.post("/api/adjustments/batch", requireAuth, async (req, res) => {
    try {
      const project = await storage.getCurrentProject(req.user!.id);
      if (!project) {
        return res.status(404).json({ message: "No project found" });
      }

      const { items } = req.body;
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: "Items array is required" });
      }

      // Validate each item
      const validatedItems = items.map(item => {
        try {
          return insertAdjustmentEntrySchema.parse(item);
        } catch (error) {
          throw new Error(`Invalid item: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      });

      // Normalize amounts and validate XOR (either debit OR credit, not both)
      const normalizedItems = validatedItems.map(item => {
        const debit = parseFloat((item.debit || "0").replace(",", "."));
        const credit = parseFloat((item.credit || "0").replace(",", "."));
        
        // Validate XOR: exactly one of debit OR credit must be > 0
        if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
          throw new Error(`Invalid entry for account ${item.accountNumber}: Either debit OR credit must be > 0 (not both, not neither)`);
        }
        
        return {
          ...item,
          debit: debit.toFixed(2),
          credit: credit.toFixed(2)
        };
      });

      // Check that debits and credits balance
      const totalDebit = normalizedItems.reduce((sum, item) => sum + parseFloat(item.debit), 0);
      const totalCredit = normalizedItems.reduce((sum, item) => sum + parseFloat(item.credit), 0);
      const tolerance = 0.01; // Allow small rounding differences
      
      if (Math.abs(totalDebit - totalCredit) > tolerance) {
        return res.status(400).json({ 
          message: `Adjustments must balance: Debit ${totalDebit.toFixed(2)} ≠ Credit ${totalCredit.toFixed(2)}` 
        });
      }

      const entries = await storage.createBatchAdjustmentEntries(project.id, normalizedItems);
      const updatedOverview = await storage.getAccountsOverview(project.id);
      
      res.json({ entries, overview: updatedOverview });
    } catch (error) {
      console.error('Batch adjustments error:', error);
      res.status(500).json({ 
        message: error instanceof Error ? error.message : "Failed to create batch adjustments" 
      });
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

      // Extract ownership percentage for the current tax year
      const coOwnersWithOwnership = coOwners.map(owner => {
        const yearKey = project.taxYear.toString();
        const ownershipYears = owner.ownershipYears as Record<string, number> || {};
        const ownershipPercentage = ownershipYears[yearKey] || 0;
        return {
          ...owner,
          ownershipPercentage: ownershipPercentage.toString()
        };
      });

      const results = TaxCalculator.distributeResults(
        accounts,
        adjustmentData,
        coOwnersWithOwnership,
        parseFloat(taxRates.stateLoanRate),
        parseFloat(taxRates.selfEmploymentTaxRate)
      );

      // Clear old results before saving new ones
      await storage.clearProcessingResults(project.id);

      // Save new results
      for (const result of results) {
        await storage.createProcessingResult(result);
      }

      res.json(results);
    } catch (error) {
      console.error("Processing error:", error);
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

  // SRU Mappings (kräver inloggning - känsliga skatteuppgifter)
  app.get("/api/sru-mappings", requireAuth, async (req, res) => {
    try {
      const mappings = await storage.getSruMappings();
      res.json(mappings);
    } catch (error) {
      res.status(500).json({ message: "Failed to get SRU mappings" });
    }
  });

  app.patch("/api/sru-mappings/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const validated = insertSruMappingSchema.partial().parse(req.body);
      const mapping = await storage.updateSruMapping(id, validated);
      res.json(mapping);
    } catch (error) {
      res.status(500).json({ message: "Failed to update SRU mapping" });
    }
  });

  // Tax Rates (kräver inloggning - känsliga skatteuppgifter)
  app.get("/api/tax-rates/:year", requireAuth, async (req, res) => {
    try {
      const year = parseInt(req.params.year);
      const taxRates = await storage.getTaxRates(year);
      res.json(taxRates);
    } catch (error) {
      res.status(500).json({ message: "Failed to get tax rates" });
    }
  });

  app.post("/api/tax-rates", requireAuth, async (req, res) => {
    try {
      const validated = insertTaxRateSchema.parse(req.body);
      const taxRates = await storage.createTaxRates(validated);
      res.json(taxRates);
    } catch (error) {
      res.status(500).json({ message: "Failed to create tax rates" });
    }
  });

  app.patch("/api/tax-rates/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const validated = insertTaxRateSchema.partial().parse(req.body);
      const taxRates = await storage.updateTaxRates(id, validated);
      res.json(taxRates);
    } catch (error) {
      res.status(500).json({ message: "Failed to update tax rates" });
    }
  });

  // AI Advisor
  app.post("/api/ai/chat", requireAuth, aiRateLimit, async (req, res) => {
    try {
      const { message, history, context } = req.body;

      if (!message || typeof message !== 'string' || message.trim().length === 0) {
        return res.status(400).json({ message: "Meddelande krävs" });
      }

      if (message.length > 2000) {
        return res.status(400).json({ message: "Meddelandet är för långt (max 2000 tecken)" });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ message: "AI-tjänsten är inte konfigurerad. Lägg till GEMINI_API_KEY i miljövariabler." });
      }

      const validHistory: AiChatMessage[] = Array.isArray(history)
        ? history.slice(-20).filter((m: any) =>
            m && typeof m.role === 'string' && typeof m.text === 'string' &&
            (m.role === 'user' || m.role === 'model')
          )
        : [];

      const advisor = getAiAdvisor();
      const response = await advisor.chat(message.trim(), validHistory, context || {});

      res.json({ response });
    } catch (error) {
      console.error("AI chat error:", error);
      const msg = error instanceof Error ? error.message : "AI-tjänsten är inte tillgänglig";
      res.status(500).json({ message: msg });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
