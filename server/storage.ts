import { 
  type User, type InsertUser,
  type Project, type InsertProject,
  type CoOwner, type InsertCoOwner,
  type SieFile, type InsertSieFile,
  type AdjustmentEntry, type InsertAdjustmentEntry,
  type ProcessingResult,
  type SruMapping, type InsertSruMapping,
  type TaxRate, type InsertTaxRate,
  type PasswordResetToken, type InsertPasswordResetToken,
  type AccountOverview,
  type Account,
  users, projects, coOwners, sieFiles, adjustmentEntries, processingResults, sruMappings, taxRates, passwordResetTokens
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc } from "drizzle-orm";
import session from "express-session";
import connectPg from "connect-pg-simple";
import { pool } from "./db";
import { SieParser } from "./services/sieParser";

export interface IStorage {
  // Users
  createUser(user: InsertUser): Promise<User>;
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  updateUser(id: number, user: Partial<User>): Promise<User>;

  // Projects
  createProject(project: InsertProject): Promise<Project>;
  getProject(id: string): Promise<Project | undefined>;
  getCurrentProject(userId: number): Promise<Project | undefined>;
  getUserProjects(userId: number): Promise<Project[]>;
  updateProject(userId: number, id: string, project: Partial<Project>): Promise<Project>;

  // Co-owners
  createCoOwner(coOwner: InsertCoOwner): Promise<CoOwner>;
  getCoOwners(projectId: string): Promise<CoOwner[]>;
  updateCoOwner(userId: number, id: string, coOwner: Partial<CoOwner>): Promise<CoOwner>;
  deleteCoOwner(userId: number, id: string): Promise<void>;

  // SIE Files
  createSieFile(sieFile: InsertSieFile): Promise<SieFile>;
  getSieFile(projectId: string): Promise<SieFile | undefined>;
  reparseSieFile(projectId: string): Promise<SieFile | undefined>;

  // Adjustment Entries
  createAdjustmentEntry(entry: InsertAdjustmentEntry & { projectId: string }): Promise<AdjustmentEntry>;
  getAdjustmentEntries(projectId: string): Promise<AdjustmentEntry[]>;
  updateAdjustmentEntry(userId: number, id: string, entry: Partial<AdjustmentEntry>): Promise<AdjustmentEntry>;
  deleteAdjustmentEntry(userId: number, id: string): Promise<void>;
  createBatchAdjustmentEntries(projectId: string, entries: Omit<InsertAdjustmentEntry, 'projectId'>[]): Promise<AdjustmentEntry[]>;
  
  // Account Overview
  getAccountsOverview(projectId: string): Promise<AccountOverview[]>;

  // Processing Results
  createProcessingResult(result: Omit<ProcessingResult, 'id' | 'createdAt'>): Promise<ProcessingResult>;
  getProcessingResults(projectId: string): Promise<ProcessingResult[]>;
  clearProcessingResults(projectId: string): Promise<void>;

  // SRU Mappings
  getSruMappings(): Promise<SruMapping[]>;
  updateSruMapping(id: string, mapping: Partial<SruMapping>): Promise<SruMapping>;

  // Tax Rates
  getTaxRates(year: number): Promise<TaxRate | undefined>;
  createTaxRates(rates: InsertTaxRate): Promise<TaxRate>;
  updateTaxRates(id: string, rates: Partial<TaxRate>): Promise<TaxRate>;

  // Password Reset
  createPasswordResetToken(userId: number, token: string, expiresAt: Date): Promise<PasswordResetToken>;
  getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined>;
  markTokenAsUsed(tokenId: string): Promise<void>;
  deleteExpiredTokens(): Promise<void>;

  // Session store
  sessionStore: session.SessionStore;
}

const PostgresSessionStore = connectPg(session);

export class DatabaseStorage implements IStorage {
  public sessionStore: session.SessionStore;
  private initialized = false;

  constructor() {
    this.sessionStore = new PostgresSessionStore({ 
      pool, 
      createTableIfMissing: true 
    });
    this.initializeDefaults();
  }

  private async initializeDefaults() {
    if (this.initialized) return;
    
    try {
      // Check if we have any SRU mappings, if not initialize defaults
      const existingSruMappings = await db.select().from(sruMappings).limit(1);
      if (existingSruMappings.length === 0) {
        const defaultMappings = [
          { accountNumber: "3000", sruCode: "701", description: "Försäljning trävaror" },
          { accountNumber: "4010", sruCode: "702", description: "Material och varor" },
          { accountNumber: "5010", sruCode: "703", description: "Lokalkostnader" },
          { accountNumber: "6110", sruCode: "704", description: "Kontorsmaterial" },
          { accountNumber: "7210", sruCode: "705", description: "Avskrivningar" },
        ];

        await db.insert(sruMappings).values(
          defaultMappings.map(mapping => ({
            ...mapping,
            isActive: true,
          }))
        );
      }

      // Check if we have tax rates for 2024, if not initialize defaults
      const existing2024Rates = await db.select().from(taxRates)
        .where(and(eq(taxRates.taxYear, 2024), eq(taxRates.isActive, true)))
        .limit(1);
      
      if (existing2024Rates.length === 0) {
        await db.insert(taxRates).values({
          taxYear: 2024,
          stateLoanRate: "1.25",
          selfEmploymentTaxRate: "28.97",
          isActive: true,
        });
      }

      // Check if we have tax rates for 2025, if not initialize defaults
      const existing2025Rates = await db.select().from(taxRates)
        .where(and(eq(taxRates.taxYear, 2025), eq(taxRates.isActive, true)))
        .limit(1);
      
      if (existing2025Rates.length === 0) {
        await db.insert(taxRates).values({
          taxYear: 2025,
          stateLoanRate: "1.25",
          selfEmploymentTaxRate: "28.97",
          isActive: true,
        });
      }

      this.initialized = true;
    } catch (error) {
      console.warn("Failed to initialize defaults:", error);
    }
  }

  // Users
  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users)
      .where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users)
      .where(eq(users.username, username));
    return user || undefined;
  }

  async updateUser(id: number, updateData: Partial<User>): Promise<User> {
    const [updated] = await db.update(users)
      .set(updateData)
      .where(eq(users.id, id))
      .returning();
    
    if (!updated) throw new Error("User not found");
    return updated;
  }

  // Projects
  async createProject(insertProject: InsertProject): Promise<Project> {
    const [project] = await db.insert(projects)
      .values(insertProject)
      .returning();
    return project;
  }

  async getProject(id: string): Promise<Project | undefined> {
    const [project] = await db.select().from(projects)
      .where(eq(projects.id, id));
    return project || undefined;
  }

  async getCurrentProject(userId: number): Promise<Project | undefined> {
    // Get the most recently created project for the user
    const [project] = await db.select().from(projects)
      .where(eq(projects.userId, userId))
      .orderBy(desc(projects.createdAt))
      .limit(1);
    
    if (!project) {
      // Create default project if none exists for user
      return this.createProject({ userId, name: "Skogsfastighet", taxYear: 2025 });
    }
    
    return project;
  }

  async getUserProjects(userId: number): Promise<Project[]> {
    return await db.select().from(projects)
      .where(eq(projects.userId, userId))
      .orderBy(projects.createdAt);
  }

  async updateProject(userId: number, id: string, project: Partial<Project>): Promise<Project> {
    const [updated] = await db.update(projects)
      .set({ ...project, updatedAt: new Date() })
      .where(and(eq(projects.id, id), eq(projects.userId, userId)))
      .returning();
    
    if (!updated) throw new Error("Project not found or access denied");
    return updated;
  }

  // Co-owners
  async createCoOwner(insertCoOwner: InsertCoOwner): Promise<CoOwner> {
    const [coOwner] = await db.insert(coOwners)
      .values(insertCoOwner)
      .returning();
    return coOwner;
  }

  async getCoOwners(projectId: string): Promise<CoOwner[]> {
    return await db.select().from(coOwners)
      .where(eq(coOwners.projectId, projectId));
  }

  async updateCoOwner(userId: number, id: string, coOwner: Partial<CoOwner>): Promise<CoOwner> {
    // First verify the user owns the project that contains this co-owner
    const existingCoOwner = await db.select()
      .from(coOwners)
      .innerJoin(projects, eq(coOwners.projectId, projects.id))
      .where(and(eq(coOwners.id, id), eq(projects.userId, userId)))
      .limit(1);

    if (existingCoOwner.length === 0) {
      throw new Error("Co-owner not found or access denied");
    }

    // If updating ownershipYears, merge with existing data and validate
    const updateData = { ...coOwner };
    if ('ownershipYears' in coOwner) {
      // Reject null or undefined values - preserve existing data
      if (coOwner.ownershipYears === null || coOwner.ownershipYears === undefined) {
        delete updateData.ownershipYears;
      }
      // Validate and merge if valid object with values
      else if (typeof coOwner.ownershipYears === 'object' && !Array.isArray(coOwner.ownershipYears) && Object.keys(coOwner.ownershipYears).length > 0) {
        // Secondary validation: ensure all values are finite numbers 0-100
        for (const [year, value] of Object.entries(coOwner.ownershipYears)) {
          if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
            throw new Error(`Invalid ownership value for ${year}: ${value}. Must be a finite number between 0 and 100.`);
          }
        }
        
        const currentOwnershipYears = existingCoOwner[0].co_owners.ownershipYears as Record<string, number>;
        updateData.ownershipYears = {
          ...currentOwnershipYears,
          ...coOwner.ownershipYears
        };
      }
      // If empty object is sent, preserve existing data
      else {
        delete updateData.ownershipYears;
      }
    }

    const [updated] = await db.update(coOwners)
      .set(updateData)
      .where(eq(coOwners.id, id))
      .returning();
    
    if (!updated) throw new Error("Co-owner not found");
    return updated;
  }

  async deleteCoOwner(userId: number, id: string): Promise<void> {
    // First verify the user owns the project that contains this co-owner
    const existingCoOwner = await db.select()
      .from(coOwners)
      .innerJoin(projects, eq(coOwners.projectId, projects.id))
      .where(and(eq(coOwners.id, id), eq(projects.userId, userId)))
      .limit(1);

    if (existingCoOwner.length === 0) {
      throw new Error("Co-owner not found or access denied");
    }

    await db.delete(coOwners).where(eq(coOwners.id, id));
  }

  // SIE Files
  async createSieFile(insertSieFile: InsertSieFile): Promise<SieFile> {
    const [sieFile] = await db.insert(sieFiles)
      .values(insertSieFile)
      .returning();
    return sieFile;
  }

  async getSieFile(projectId: string): Promise<SieFile | undefined> {
    const [sieFile] = await db.select().from(sieFiles)
      .where(eq(sieFiles.projectId, projectId));
    return sieFile || undefined;
  }

  async reparseSieFile(projectId: string): Promise<SieFile | undefined> {
    const sieFile = await this.getSieFile(projectId);
    if (!sieFile) {
      return undefined;
    }

    // Re-parse the SIE file content with improved parser
    const accounts = SieParser.parseSie4File(sieFile.content);
    
    // Update the SIE file with new parsed accounts
    const [updated] = await db.update(sieFiles)
      .set({ accounts: accounts })
      .where(eq(sieFiles.projectId, projectId))
      .returning();
    
    return updated || undefined;
  }

  // Adjustment Entries
  async createAdjustmentEntry(insertEntry: InsertAdjustmentEntry & { projectId: string }): Promise<AdjustmentEntry> {
    const [entry] = await db.insert(adjustmentEntries)
      .values({
        ...insertEntry,
        debit: insertEntry.debit ?? "0",
        credit: insertEntry.credit ?? "0",
      })
      .returning();
    return entry;
  }

  async getAdjustmentEntries(projectId: string): Promise<AdjustmentEntry[]> {
    return await db.select().from(adjustmentEntries)
      .where(eq(adjustmentEntries.projectId, projectId));
  }

  async updateAdjustmentEntry(userId: number, id: string, entry: Partial<AdjustmentEntry>): Promise<AdjustmentEntry> {
    // First verify the user owns the project that contains this adjustment
    const existingEntry = await db.select()
      .from(adjustmentEntries)
      .innerJoin(projects, eq(adjustmentEntries.projectId, projects.id))
      .where(and(eq(adjustmentEntries.id, id), eq(projects.userId, userId)))
      .limit(1);

    if (existingEntry.length === 0) {
      throw new Error("Adjustment entry not found or access denied");
    }

    const [updated] = await db.update(adjustmentEntries)
      .set(entry)
      .where(eq(adjustmentEntries.id, id))
      .returning();
    
    if (!updated) throw new Error("Adjustment entry not found");
    return updated;
  }

  async deleteAdjustmentEntry(userId: number, id: string): Promise<void> {
    // First verify the user owns the project that contains this adjustment
    const existingEntry = await db.select()
      .from(adjustmentEntries)
      .innerJoin(projects, eq(adjustmentEntries.projectId, projects.id))
      .where(and(eq(adjustmentEntries.id, id), eq(projects.userId, userId)))
      .limit(1);

    if (existingEntry.length === 0) {
      throw new Error("Adjustment entry not found or access denied");
    }

    await db.delete(adjustmentEntries).where(eq(adjustmentEntries.id, id));
  }

  async createBatchAdjustmentEntries(projectId: string, entries: Omit<InsertAdjustmentEntry, 'projectId'>[]): Promise<AdjustmentEntry[]> {
    const insertData = entries.map(entry => ({
      ...entry,
      projectId,
      debit: entry.debit ?? "0",
      credit: entry.credit ?? "0",
    }));

    const created = await db.insert(adjustmentEntries)
      .values(insertData)
      .returning();
    
    return created;
  }

  async getAccountsOverview(projectId: string): Promise<AccountOverview[]> {
    // Get SIE file accounts
    const sieFile = await this.getSieFile(projectId);
    if (!sieFile) {
      return [];
    }

    const accounts = sieFile.accounts as Account[];
    
    // Get all adjustments for this project
    const adjustments = await this.getAdjustmentEntries(projectId);
    
    // Group adjustments by account number
    const adjustmentsByAccount = adjustments.reduce((acc, adjustment) => {
      if (!acc[adjustment.accountNumber]) {
        acc[adjustment.accountNumber] = [];
      }
      acc[adjustment.accountNumber].push(adjustment);
      return acc;
    }, {} as Record<string, AdjustmentEntry[]>);

    // Create overview for each account
    const overview: AccountOverview[] = accounts.map(account => {
      const accountAdjustments = adjustmentsByAccount[account.number] || [];
      
      const adjustmentDebit = accountAdjustments.reduce((sum, adj) => 
        sum + (parseFloat(adj.debit || "0")), 0);
      const adjustmentCredit = accountAdjustments.reduce((sum, adj) => 
        sum + (parseFloat(adj.credit || "0")), 0);
      const adjustmentNet = adjustmentDebit - adjustmentCredit;
      
      return {
        accountNumber: account.number,
        name: account.name,
        openingBalance: account.balance,
        adjustmentDebit,
        adjustmentCredit,
        adjustmentNet,
        existingAdjustments: accountAdjustments.length,
        finalBalance: account.balance + adjustmentNet
      };
    });

    return overview.sort((a, b) => a.accountNumber.localeCompare(b.accountNumber));
  }

  // Processing Results
  async createProcessingResult(result: Omit<ProcessingResult, 'id' | 'createdAt'>): Promise<ProcessingResult> {
    const [processingResult] = await db.insert(processingResults)
      .values(result)
      .returning();
    return processingResult;
  }

  async getProcessingResults(projectId: string): Promise<ProcessingResult[]> {
    return await db.select().from(processingResults)
      .where(eq(processingResults.projectId, projectId));
  }

  async clearProcessingResults(projectId: string): Promise<void> {
    await db.delete(processingResults)
      .where(eq(processingResults.projectId, projectId));
  }

  // SRU Mappings
  async getSruMappings(): Promise<SruMapping[]> {
    await this.initializeDefaults();
    return await db.select().from(sruMappings)
      .where(eq(sruMappings.isActive, true));
  }

  async updateSruMapping(id: string, mapping: Partial<SruMapping>): Promise<SruMapping> {
    const [updated] = await db.update(sruMappings)
      .set(mapping)
      .where(eq(sruMappings.id, id))
      .returning();
    
    if (!updated) throw new Error("SRU mapping not found");
    return updated;
  }

  // Tax Rates
  async getTaxRates(year: number): Promise<TaxRate | undefined> {
    await this.initializeDefaults();
    const [taxRate] = await db.select().from(taxRates)
      .where(and(eq(taxRates.taxYear, year), eq(taxRates.isActive, true)));
    return taxRate || undefined;
  }

  async createTaxRates(insertRates: InsertTaxRate): Promise<TaxRate> {
    const [taxRate] = await db.insert(taxRates)
      .values(insertRates)
      .returning();
    return taxRate;
  }

  async updateTaxRates(id: string, rates: Partial<TaxRate>): Promise<TaxRate> {
    const [updated] = await db.update(taxRates)
      .set(rates)
      .where(eq(taxRates.id, id))
      .returning();
    
    if (!updated) throw new Error("Tax rates not found");
    return updated;
  }

  // Password Reset
  async createPasswordResetToken(userId: number, token: string, expiresAt: Date): Promise<PasswordResetToken> {
    const [resetToken] = await db.insert(passwordResetTokens)
      .values({ userId, token, expiresAt, used: false })
      .returning();
    return resetToken;
  }

  async getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined> {
    const [resetToken] = await db.select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.token, token))
      .limit(1);
    return resetToken || undefined;
  }

  async markTokenAsUsed(tokenId: string): Promise<void> {
    await db.update(passwordResetTokens)
      .set({ used: true })
      .where(eq(passwordResetTokens.id, tokenId));
  }

  async deleteExpiredTokens(): Promise<void> {
    await db.delete(passwordResetTokens)
      .where(and(
        eq(passwordResetTokens.used, false),
        sql`${passwordResetTokens.expiresAt} < NOW()`
      ));
  }
}

export const storage = new DatabaseStorage();