import { 
  type Project, type InsertProject,
  type CoOwner, type InsertCoOwner,
  type SieFile, type InsertSieFile,
  type AdjustmentEntry, type InsertAdjustmentEntry,
  type ProcessingResult,
  type SruMapping, type InsertSruMapping,
  type TaxRate, type InsertTaxRate
} from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // Projects
  createProject(project: InsertProject): Promise<Project>;
  getProject(id: string): Promise<Project | undefined>;
  getCurrentProject(): Promise<Project | undefined>;
  updateProject(id: string, project: Partial<Project>): Promise<Project>;

  // Co-owners
  createCoOwner(coOwner: InsertCoOwner): Promise<CoOwner>;
  getCoOwners(projectId: string): Promise<CoOwner[]>;
  updateCoOwner(id: string, coOwner: Partial<CoOwner>): Promise<CoOwner>;
  deleteCoOwner(id: string): Promise<void>;

  // SIE Files
  createSieFile(sieFile: InsertSieFile): Promise<SieFile>;
  getSieFile(projectId: string): Promise<SieFile | undefined>;

  // Adjustment Entries
  createAdjustmentEntry(entry: InsertAdjustmentEntry): Promise<AdjustmentEntry>;
  getAdjustmentEntries(projectId: string): Promise<AdjustmentEntry[]>;
  updateAdjustmentEntry(id: string, entry: Partial<AdjustmentEntry>): Promise<AdjustmentEntry>;
  deleteAdjustmentEntry(id: string): Promise<void>;

  // Processing Results
  createProcessingResult(result: Omit<ProcessingResult, 'id' | 'createdAt'>): Promise<ProcessingResult>;
  getProcessingResults(projectId: string): Promise<ProcessingResult[]>;

  // SRU Mappings
  getSruMappings(): Promise<SruMapping[]>;
  updateSruMapping(id: string, mapping: Partial<SruMapping>): Promise<SruMapping>;

  // Tax Rates
  getTaxRates(year: number): Promise<TaxRate | undefined>;
  createTaxRates(rates: InsertTaxRate): Promise<TaxRate>;
  updateTaxRates(id: string, rates: Partial<TaxRate>): Promise<TaxRate>;
}

export class MemStorage implements IStorage {
  private projects: Map<string, Project> = new Map();
  private coOwners: Map<string, CoOwner> = new Map();
  private sieFiles: Map<string, SieFile> = new Map();
  private adjustmentEntries: Map<string, AdjustmentEntry> = new Map();
  private processingResults: Map<string, ProcessingResult> = new Map();
  private sruMappings: Map<string, SruMapping> = new Map();
  private taxRates: Map<string, TaxRate> = new Map();
  private currentProjectId: string | null = null;

  constructor() {
    this.initializeDefaults();
  }

  private initializeDefaults() {
    // Initialize default SRU mappings
    const defaultMappings = [
      { accountNumber: "3000", sruCode: "701", description: "Försäljning trävaror" },
      { accountNumber: "4010", sruCode: "702", description: "Material och varor" },
      { accountNumber: "5010", sruCode: "703", description: "Lokalkostnader" },
      { accountNumber: "6110", sruCode: "704", description: "Kontorsmaterial" },
      { accountNumber: "7210", sruCode: "705", description: "Avskrivningar" },
    ];

    defaultMappings.forEach(mapping => {
      const id = randomUUID();
      this.sruMappings.set(id, {
        id,
        ...mapping,
        isActive: true,
      });
    });

    // Initialize default tax rates for 2024
    const taxRateId = randomUUID();
    this.taxRates.set(taxRateId, {
      id: taxRateId,
      taxYear: 2024,
      stateLoanRate: "1.25",
      selfEmploymentTaxRate: "28.97",
      isActive: true,
    });
  }

  async createProject(insertProject: InsertProject): Promise<Project> {
    const id = randomUUID();
    const project: Project = {
      ...insertProject,
      id,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.projects.set(id, project);
    this.currentProjectId = id;
    return project;
  }

  async getProject(id: string): Promise<Project | undefined> {
    return this.projects.get(id);
  }

  async getCurrentProject(): Promise<Project | undefined> {
    if (!this.currentProjectId) {
      // Create default project if none exists
      return this.createProject({ name: "Skogsfastighet", taxYear: 2024 });
    }
    return this.projects.get(this.currentProjectId);
  }

  async updateProject(id: string, project: Partial<Project>): Promise<Project> {
    const existing = this.projects.get(id);
    if (!existing) throw new Error("Project not found");
    
    const updated: Project = { ...existing, ...project, updatedAt: new Date() };
    this.projects.set(id, updated);
    return updated;
  }

  async createCoOwner(insertCoOwner: InsertCoOwner): Promise<CoOwner> {
    const id = randomUUID();
    const coOwner: CoOwner = {
      ...insertCoOwner,
      ownershipPercentage: insertCoOwner.ownershipPercentage.toString(),
      id,
      createdAt: new Date(),
    };
    this.coOwners.set(id, coOwner);
    return coOwner;
  }

  async getCoOwners(projectId: string): Promise<CoOwner[]> {
    return Array.from(this.coOwners.values()).filter(o => o.projectId === projectId);
  }

  async updateCoOwner(id: string, coOwner: Partial<CoOwner>): Promise<CoOwner> {
    const existing = this.coOwners.get(id);
    if (!existing) throw new Error("Co-owner not found");
    
    const updated: CoOwner = { ...existing, ...coOwner };
    this.coOwners.set(id, updated);
    return updated;
  }

  async deleteCoOwner(id: string): Promise<void> {
    this.coOwners.delete(id);
  }

  async createSieFile(insertSieFile: InsertSieFile): Promise<SieFile> {
    const id = randomUUID();
    const sieFile: SieFile = {
      ...insertSieFile,
      id,
      uploadedAt: new Date(),
    };
    this.sieFiles.set(id, sieFile);
    return sieFile;
  }

  async getSieFile(projectId: string): Promise<SieFile | undefined> {
    return Array.from(this.sieFiles.values()).find(f => f.projectId === projectId);
  }

  async createAdjustmentEntry(insertEntry: InsertAdjustmentEntry): Promise<AdjustmentEntry> {
    const id = randomUUID();
    const entry: AdjustmentEntry = {
      ...insertEntry,
      debit: insertEntry.debit ?? "0",
      credit: insertEntry.credit ?? "0",
      id,
      createdAt: new Date(),
    };
    this.adjustmentEntries.set(id, entry);
    return entry;
  }

  async getAdjustmentEntries(projectId: string): Promise<AdjustmentEntry[]> {
    return Array.from(this.adjustmentEntries.values()).filter(e => e.projectId === projectId);
  }

  async updateAdjustmentEntry(id: string, entry: Partial<AdjustmentEntry>): Promise<AdjustmentEntry> {
    const existing = this.adjustmentEntries.get(id);
    if (!existing) throw new Error("Adjustment entry not found");
    
    const updated: AdjustmentEntry = { ...existing, ...entry };
    this.adjustmentEntries.set(id, updated);
    return updated;
  }

  async deleteAdjustmentEntry(id: string): Promise<void> {
    this.adjustmentEntries.delete(id);
  }

  async createProcessingResult(result: Omit<ProcessingResult, 'id' | 'createdAt'>): Promise<ProcessingResult> {
    const id = randomUUID();
    const processingResult: ProcessingResult = {
      ...result,
      id,
      createdAt: new Date(),
    };
    this.processingResults.set(id, processingResult);
    return processingResult;
  }

  async getProcessingResults(projectId: string): Promise<ProcessingResult[]> {
    return Array.from(this.processingResults.values()).filter(r => r.projectId === projectId);
  }

  async getSruMappings(): Promise<SruMapping[]> {
    return Array.from(this.sruMappings.values()).filter(m => m.isActive);
  }

  async updateSruMapping(id: string, mapping: Partial<SruMapping>): Promise<SruMapping> {
    const existing = this.sruMappings.get(id);
    if (!existing) throw new Error("SRU mapping not found");
    
    const updated: SruMapping = { ...existing, ...mapping };
    this.sruMappings.set(id, updated);
    return updated;
  }

  async getTaxRates(year: number): Promise<TaxRate | undefined> {
    return Array.from(this.taxRates.values()).find(r => r.taxYear === year && r.isActive);
  }

  async createTaxRates(insertRates: InsertTaxRate): Promise<TaxRate> {
    const id = randomUUID();
    const taxRates: TaxRate = {
      ...insertRates,
      id,
    };
    this.taxRates.set(id, taxRates);
    return taxRates;
  }

  async updateTaxRates(id: string, rates: Partial<TaxRate>): Promise<TaxRate> {
    const existing = this.taxRates.get(id);
    if (!existing) throw new Error("Tax rates not found");
    
    const updated: TaxRate = { ...existing, ...rates };
    this.taxRates.set(id, updated);
    return updated;
  }
}

export const storage = new MemStorage();
