import {
  type User,
  type InsertUser,
  type Project,
  type InsertProject,
  type CoOwner,
  type InsertCoOwner,
  type SieFile,
  type InsertSieFile,
  type AdjustmentEntry,
  type InsertAdjustmentEntry,
  type ProcessingResult,
  type SruMapping,
  type InsertSruMapping,
  type TaxRate,
  type InsertTaxRate,
  type AccountOverview,
  type Account,
} from "@shared/schema";
import { db } from "./db";
import { FieldValue, Timestamp, DocumentReference, DocumentData } from "firebase-admin/firestore";
import { SieParser } from "./services/sieParser";

// ─── Helper: convert Firestore Timestamp → Date ──────────────────────────────

function toDate(ts: any): Date {
  if (!ts) return new Date();
  if (ts instanceof Timestamp) return ts.toDate();
  if (ts instanceof Date) return ts;
  return new Date(ts);
}

function docToUser(id: string, data: DocumentData): User {
  return {
    id,
    username: data.username ?? "",
    email: data.email ?? "",
    name: data.name ?? null,
    createdAt: toDate(data.createdAt),
  };
}

function docToProject(id: string, data: DocumentData): Project {
  return {
    id,
    userId: data.userId,
    name: data.name,
    taxYear: data.taxYear,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function docToCoOwner(id: string, data: DocumentData): CoOwner {
  return {
    id,
    projectId: data.projectId,
    name: data.name,
    personalNumber: data.personalNumber,
    ownershipYears: data.ownershipYears ?? {},
    createdAt: toDate(data.createdAt),
  };
}

function docToSieFile(id: string, data: DocumentData): SieFile {
  return {
    id,
    projectId: data.projectId,
    filename: data.filename,
    content: data.content,
    accounts: data.accounts ?? [],
    uploadedAt: toDate(data.uploadedAt),
  };
}

function docToAdjustment(id: string, data: DocumentData): AdjustmentEntry {
  return {
    id,
    projectId: data.projectId,
    accountNumber: data.accountNumber,
    description: data.description,
    debit: data.debit ?? "0",
    credit: data.credit ?? "0",
    createdAt: toDate(data.createdAt),
  };
}

function docToResult(id: string, data: DocumentData): ProcessingResult {
  return {
    id,
    projectId: data.projectId,
    coOwnerId: data.coOwnerId,
    neFormData: data.neFormData,
    capitalBase: data.capitalBase ?? null,
    interestAllocation: data.interestAllocation ?? null,
    selfEmploymentTaxDeduction: data.selfEmploymentTaxDeduction ?? null,
    createdAt: toDate(data.createdAt),
  };
}

function docToSruMapping(id: string, data: DocumentData): SruMapping {
  return {
    id,
    accountNumber: data.accountNumber,
    sruCode: data.sruCode,
    description: data.description,
    isActive: data.isActive ?? true,
  };
}

function docToTaxRate(id: string, data: DocumentData): TaxRate {
  return {
    id,
    taxYear: data.taxYear,
    stateLoanRate: data.stateLoanRate,
    selfEmploymentTaxRate: data.selfEmploymentTaxRate,
    isActive: data.isActive ?? true,
  };
}

// ─── Storage interface ────────────────────────────────────────────────────────

export interface IStorage {
  // Users
  createUser(uid: string, user: Omit<InsertUser, "password">): Promise<User>;
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  updateUser(id: string, user: Partial<User>): Promise<User>;

  // Projects
  createProject(project: InsertProject): Promise<Project>;
  getProject(id: string): Promise<Project | undefined>;
  getCurrentProject(userId: string): Promise<Project | undefined>;
  getUserProjects(userId: string): Promise<Project[]>;
  updateProject(userId: string, id: string, project: Partial<Project>): Promise<Project>;

  // Co-owners
  createCoOwner(coOwner: InsertCoOwner): Promise<CoOwner>;
  getCoOwners(projectId: string): Promise<CoOwner[]>;
  updateCoOwner(userId: string, id: string, coOwner: Partial<CoOwner>): Promise<CoOwner>;
  deleteCoOwner(userId: string, id: string): Promise<void>;

  // SIE Files
  createSieFile(sieFile: InsertSieFile): Promise<SieFile>;
  getSieFile(projectId: string): Promise<SieFile | undefined>;
  reparseSieFile(projectId: string): Promise<SieFile | undefined>;

  // Adjustment Entries
  createAdjustmentEntry(entry: InsertAdjustmentEntry & { projectId: string }): Promise<AdjustmentEntry>;
  getAdjustmentEntries(projectId: string): Promise<AdjustmentEntry[]>;
  deleteAdjustmentEntry(userId: string, id: string): Promise<void>;
  createBatchAdjustmentEntries(projectId: string, entries: InsertAdjustmentEntry[]): Promise<AdjustmentEntry[]>;

  // Account Overview
  getAccountsOverview(projectId: string): Promise<AccountOverview[]>;

  // Processing Results
  createProcessingResult(result: Omit<ProcessingResult, "id" | "createdAt">): Promise<ProcessingResult>;
  getProcessingResults(projectId: string): Promise<ProcessingResult[]>;
  clearProcessingResults(projectId: string): Promise<void>;

  // SRU Mappings
  getSruMappings(): Promise<SruMapping[]>;
  updateSruMapping(id: string, mapping: Partial<SruMapping>): Promise<SruMapping>;

  // Tax Rates
  getTaxRates(year: number): Promise<TaxRate | undefined>;
  createTaxRates(rates: InsertTaxRate): Promise<TaxRate>;
  updateTaxRates(id: string, rates: Partial<TaxRate>): Promise<TaxRate>;
}

// ─── FirestoreStorage implementation ─────────────────────────────────────────

export class FirestoreStorage implements IStorage {
  private defaultsInitialized = false;

  private async ensureDefaults() {
    if (this.defaultsInitialized) return;
    this.defaultsInitialized = true;

    try {
      const sruSnap = await db.collection("sruMappings")
        .where("isActive", "==", true)
        .limit(1)
        .get();

      if (sruSnap.empty) {
        const defaultMappings = [
          { accountNumber: "3000", sruCode: "701", description: "Försäljning trävaror" },
          { accountNumber: "4010", sruCode: "702", description: "Material och varor" },
          { accountNumber: "5010", sruCode: "703", description: "Lokalkostnader" },
          { accountNumber: "6110", sruCode: "704", description: "Kontorsmaterial" },
          { accountNumber: "7210", sruCode: "705", description: "Avskrivningar" },
        ];
        const batch = db.batch();
        for (const m of defaultMappings) {
          const ref = db.collection("sruMappings").doc();
          batch.set(ref, { ...m, isActive: true });
        }
        await batch.commit();
      }

      for (const year of [2024, 2025]) {
        const rateSnap = await db.collection("taxRates")
          .where("taxYear", "==", year)
          .where("isActive", "==", true)
          .limit(1)
          .get();

        if (rateSnap.empty) {
          await db.collection("taxRates").add({
            taxYear: year,
            stateLoanRate: "1.25",
            selfEmploymentTaxRate: "28.97",
            isActive: true,
          });
        }
      }
    } catch (err) {
      console.warn("Failed to initialize defaults:", err);
    }
  }

  // ── Users ──────────────────────────────────────────────────────────────────

  async createUser(uid: string, user: Omit<InsertUser, "password">): Promise<User> {
    const data = {
      username: user.username,
      email: user.email,
      name: user.name ?? null,
      createdAt: FieldValue.serverTimestamp(),
    };
    await db.collection("users").doc(uid).set(data);
    return docToUser(uid, { ...data, createdAt: new Date() });
  }

  async getUser(id: string): Promise<User | undefined> {
    const snap = await db.collection("users").doc(id).get();
    if (!snap.exists) return undefined;
    return docToUser(snap.id, snap.data()!);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const snap = await db.collection("users")
      .where("username", "==", username)
      .limit(1)
      .get();
    if (snap.empty) return undefined;
    const doc = snap.docs[0];
    return docToUser(doc.id, doc.data());
  }

  async updateUser(id: string, user: Partial<User>): Promise<User> {
    const ref = db.collection("users").doc(id);
    await ref.update(user as Record<string, any>);
    const snap = await ref.get();
    return docToUser(snap.id, snap.data()!);
  }

  // ── Projects ───────────────────────────────────────────────────────────────

  async createProject(insertProject: InsertProject): Promise<Project> {
    const now = FieldValue.serverTimestamp();
    const data = {
      userId: insertProject.userId,
      name: insertProject.name,
      taxYear: insertProject.taxYear,
      createdAt: now,
      updatedAt: now,
    };
    const ref = await db.collection("projects").add(data);
    const ts = new Date();
    return docToProject(ref.id, { ...data, createdAt: ts, updatedAt: ts });
  }

  async getProject(id: string): Promise<Project | undefined> {
    const snap = await db.collection("projects").doc(id).get();
    if (!snap.exists) return undefined;
    return docToProject(snap.id, snap.data()!);
  }

  async getCurrentProject(userId: string): Promise<Project | undefined> {
    const snap = await db.collection("projects")
      .where("userId", "==", userId)
      .orderBy("createdAt", "desc")
      .limit(1)
      .get();

    if (snap.empty) {
      return this.createProject({ userId, name: "Skogsfastighet", taxYear: 2025 });
    }
    const doc = snap.docs[0];
    return docToProject(doc.id, doc.data());
  }

  async getUserProjects(userId: string): Promise<Project[]> {
    const snap = await db.collection("projects")
      .where("userId", "==", userId)
      .orderBy("createdAt", "asc")
      .get();
    return snap.docs.map(d => docToProject(d.id, d.data()));
  }

  async updateProject(userId: string, id: string, project: Partial<Project>): Promise<Project> {
    const ref = db.collection("projects").doc(id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()!.userId !== userId) {
      throw new Error("Project not found or access denied");
    }
    await ref.update({ ...project, updatedAt: FieldValue.serverTimestamp() });
    const updated = await ref.get();
    return docToProject(updated.id, updated.data()!);
  }

  // ── Co-owners ──────────────────────────────────────────────────────────────

  async createCoOwner(insertCoOwner: InsertCoOwner): Promise<CoOwner> {
    const data = {
      projectId: insertCoOwner.projectId,
      name: insertCoOwner.name,
      personalNumber: insertCoOwner.personalNumber,
      ownershipYears: insertCoOwner.ownershipYears,
      createdAt: FieldValue.serverTimestamp(),
    };
    const ref = await db.collection("projects")
      .doc(insertCoOwner.projectId)
      .collection("coOwners")
      .add(data);
    return docToCoOwner(ref.id, { ...data, createdAt: new Date() });
  }

  async getCoOwners(projectId: string): Promise<CoOwner[]> {
    const snap = await db.collection("projects")
      .doc(projectId)
      .collection("coOwners")
      .get();
    return snap.docs.map(d => docToCoOwner(d.id, d.data()));
  }

  /** Find the Firestore ref for a co-owner by searching the user's projects. */
  private async findCoOwnerRef(
    userId: string,
    coOwnerId: string
  ): Promise<DocumentReference | null> {
    const projects = await this.getUserProjects(userId);
    for (const project of projects) {
      const ref = db.collection("projects")
        .doc(project.id)
        .collection("coOwners")
        .doc(coOwnerId);
      const snap = await ref.get();
      if (snap.exists) return ref;
    }
    return null;
  }

  async updateCoOwner(userId: string, id: string, coOwner: Partial<CoOwner>): Promise<CoOwner> {
    const ref = await this.findCoOwnerRef(userId, id);
    if (!ref) throw new Error("Co-owner not found or access denied");

    const current = await ref.get();
    const updateData: Record<string, any> = { ...coOwner };

    // Merge ownershipYears instead of replacing
    if ("ownershipYears" in coOwner && coOwner.ownershipYears) {
      const existing = current.data()!.ownershipYears ?? {};
      updateData.ownershipYears = { ...existing, ...coOwner.ownershipYears };
    }

    await ref.update(updateData);
    const updated = await ref.get();
    return docToCoOwner(updated.id, updated.data()!);
  }

  async deleteCoOwner(userId: string, id: string): Promise<void> {
    const ref = await this.findCoOwnerRef(userId, id);
    if (!ref) throw new Error("Co-owner not found or access denied");
    await ref.delete();
  }

  // ── SIE Files ──────────────────────────────────────────────────────────────

  async createSieFile(insertSieFile: InsertSieFile): Promise<SieFile> {
    const projectRef = db.collection("projects").doc(insertSieFile.projectId);

    // Delete any existing SIE file for this project
    const existing = await projectRef.collection("sieFiles").get();
    const batch = db.batch();
    existing.docs.forEach(d => batch.delete(d.ref));

    const newRef = projectRef.collection("sieFiles").doc();
    const data = {
      projectId: insertSieFile.projectId,
      filename: insertSieFile.filename,
      content: insertSieFile.content,
      accounts: insertSieFile.accounts,
      uploadedAt: FieldValue.serverTimestamp(),
    };
    batch.set(newRef, data);
    await batch.commit();

    return docToSieFile(newRef.id, { ...data, uploadedAt: new Date() });
  }

  async getSieFile(projectId: string): Promise<SieFile | undefined> {
    const snap = await db.collection("projects")
      .doc(projectId)
      .collection("sieFiles")
      .limit(1)
      .get();
    if (snap.empty) return undefined;
    const doc = snap.docs[0];
    return docToSieFile(doc.id, doc.data());
  }

  async reparseSieFile(projectId: string): Promise<SieFile | undefined> {
    const sieFile = await this.getSieFile(projectId);
    if (!sieFile) return undefined;

    const accounts = SieParser.parseSie4File(sieFile.content);
    const ref = db.collection("projects").doc(projectId).collection("sieFiles").doc(sieFile.id);
    await ref.update({ accounts });
    return { ...sieFile, accounts };
  }

  // ── Adjustment Entries ─────────────────────────────────────────────────────

  async createAdjustmentEntry(
    insertEntry: InsertAdjustmentEntry & { projectId: string }
  ): Promise<AdjustmentEntry> {
    const data = {
      projectId: insertEntry.projectId,
      accountNumber: insertEntry.accountNumber,
      description: insertEntry.description,
      debit: insertEntry.debit ?? "0",
      credit: insertEntry.credit ?? "0",
      createdAt: FieldValue.serverTimestamp(),
    };
    const ref = await db.collection("projects")
      .doc(insertEntry.projectId)
      .collection("adjustments")
      .add(data);
    return docToAdjustment(ref.id, { ...data, createdAt: new Date() });
  }

  async getAdjustmentEntries(projectId: string): Promise<AdjustmentEntry[]> {
    const snap = await db.collection("projects")
      .doc(projectId)
      .collection("adjustments")
      .get();
    return snap.docs.map(d => docToAdjustment(d.id, d.data()));
  }

  async deleteAdjustmentEntry(userId: string, id: string): Promise<void> {
    const projects = await this.getUserProjects(userId);
    for (const project of projects) {
      const ref = db.collection("projects")
        .doc(project.id)
        .collection("adjustments")
        .doc(id);
      const snap = await ref.get();
      if (snap.exists) {
        await ref.delete();
        return;
      }
    }
    throw new Error("Adjustment entry not found or access denied");
  }

  async createBatchAdjustmentEntries(
    projectId: string,
    entries: InsertAdjustmentEntry[]
  ): Promise<AdjustmentEntry[]> {
    const batch = db.batch();
    const refs: DocumentReference[] = [];

    for (const entry of entries) {
      const ref = db.collection("projects").doc(projectId).collection("adjustments").doc();
      refs.push(ref);
      batch.set(ref, {
        projectId,
        accountNumber: entry.accountNumber,
        description: entry.description,
        debit: entry.debit ?? "0",
        credit: entry.credit ?? "0",
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();

    const now = new Date();
    return refs.map((ref, i) =>
      docToAdjustment(ref.id, {
        projectId,
        ...entries[i],
        debit: entries[i].debit ?? "0",
        credit: entries[i].credit ?? "0",
        createdAt: now,
      })
    );
  }

  async getAccountsOverview(projectId: string): Promise<AccountOverview[]> {
    const sieFile = await this.getSieFile(projectId);
    if (!sieFile) return [];

    const accounts = sieFile.accounts as Account[];
    const adjustments = await this.getAdjustmentEntries(projectId);

    const adjustmentsByAccount = adjustments.reduce((acc, adj) => {
      if (!acc[adj.accountNumber]) acc[adj.accountNumber] = [];
      acc[adj.accountNumber].push(adj);
      return acc;
    }, {} as Record<string, AdjustmentEntry[]>);

    return accounts
      .map(account => {
        const acctAdj = adjustmentsByAccount[account.number] || [];
        const adjDebit = acctAdj.reduce((sum, a) => sum + parseFloat(a.debit || "0"), 0);
        const adjCredit = acctAdj.reduce((sum, a) => sum + parseFloat(a.credit || "0"), 0);
        const adjNet = adjDebit - adjCredit;
        return {
          accountNumber: account.number,
          name: account.name,
          openingBalance: account.balance,
          adjustmentDebit: adjDebit,
          adjustmentCredit: adjCredit,
          adjustmentNet: adjNet,
          existingAdjustments: acctAdj.length,
          finalBalance: account.balance + adjNet,
        };
      })
      .sort((a, b) => a.accountNumber.localeCompare(b.accountNumber));
  }

  // ── Processing Results ─────────────────────────────────────────────────────

  async createProcessingResult(
    result: Omit<ProcessingResult, "id" | "createdAt">
  ): Promise<ProcessingResult> {
    const data = { ...result, createdAt: FieldValue.serverTimestamp() };
    const ref = await db.collection("projects")
      .doc(result.projectId)
      .collection("results")
      .add(data);
    return docToResult(ref.id, { ...data, createdAt: new Date() });
  }

  async getProcessingResults(projectId: string): Promise<ProcessingResult[]> {
    const snap = await db.collection("projects")
      .doc(projectId)
      .collection("results")
      .get();
    return snap.docs.map(d => docToResult(d.id, d.data()));
  }

  async clearProcessingResults(projectId: string): Promise<void> {
    const snap = await db.collection("projects")
      .doc(projectId)
      .collection("results")
      .get();
    const batch = db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
  }

  // ── SRU Mappings ───────────────────────────────────────────────────────────

  async getSruMappings(): Promise<SruMapping[]> {
    await this.ensureDefaults();
    const snap = await db.collection("sruMappings")
      .where("isActive", "==", true)
      .get();
    return snap.docs.map(d => docToSruMapping(d.id, d.data()));
  }

  async updateSruMapping(id: string, mapping: Partial<SruMapping>): Promise<SruMapping> {
    const ref = db.collection("sruMappings").doc(id);
    await ref.update(mapping as Record<string, any>);
    const snap = await ref.get();
    if (!snap.exists) throw new Error("SRU mapping not found");
    return docToSruMapping(snap.id, snap.data()!);
  }

  // ── Tax Rates ──────────────────────────────────────────────────────────────

  async getTaxRates(year: number): Promise<TaxRate | undefined> {
    await this.ensureDefaults();
    const snap = await db.collection("taxRates")
      .where("taxYear", "==", year)
      .where("isActive", "==", true)
      .limit(1)
      .get();
    if (snap.empty) return undefined;
    const doc = snap.docs[0];
    return docToTaxRate(doc.id, doc.data());
  }

  async createTaxRates(insertRates: InsertTaxRate): Promise<TaxRate> {
    const ref = await db.collection("taxRates").add(insertRates);
    const snap = await ref.get();
    return docToTaxRate(snap.id, snap.data()!);
  }

  async updateTaxRates(id: string, rates: Partial<TaxRate>): Promise<TaxRate> {
    const ref = db.collection("taxRates").doc(id);
    await ref.update(rates as Record<string, any>);
    const snap = await ref.get();
    if (!snap.exists) throw new Error("Tax rates not found");
    return docToTaxRate(snap.id, snap.data()!);
  }
}

export const storage = new FirestoreStorage();
