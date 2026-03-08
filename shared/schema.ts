import { z } from "zod";

// ─── TypeScript interfaces (replaces Drizzle table types) ───────────────────

export interface User {
  id: string;          // Firebase UID
  username: string;    // Display name / login handle
  email: string;
  name?: string | null;
  createdAt: Date;
}

export type PublicUser = Omit<User, never>; // All fields are public (no password)

export interface Project {
  id: string;
  userId: string;      // Firebase UID
  name: string;
  taxYear: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CoOwner {
  id: string;
  projectId: string;
  name: string;
  personalNumber: string;
  ownershipYears: Record<string, number>;
  createdAt: Date;
}

export interface SieFile {
  id: string;
  projectId: string;
  filename: string;
  content: string;
  accounts: Account[];
  uploadedAt: Date;
}

export interface AdjustmentEntry {
  id: string;
  projectId: string;
  accountNumber: string;
  description: string;
  debit: string;
  credit: string;
  createdAt: Date;
}

export interface ProcessingResult {
  id: string;
  projectId: string;
  coOwnerId: string;
  neFormData: NEFormData;
  capitalBase: string | null;
  interestAllocation: string | null;
  selfEmploymentTaxDeduction: string | null;
  createdAt: Date;
}

export interface SruMapping {
  id: string;
  accountNumber: string;
  sruCode: string;
  description: string;
  isActive: boolean;
}

export interface TaxRate {
  id: string;
  taxYear: number;
  stateLoanRate: string;
  selfEmploymentTaxRate: string;
  isActive: boolean;
}

// ─── Zod validation schemas ──────────────────────────────────────────────────

export const insertUserSchema = z.object({
  username: z.string().min(3, "Användarnamn måste vara minst 3 tecken"),
  email: z.string().email("Ogiltig e-postadress"),
  password: z.string().min(6, "Lösenord måste vara minst 6 tecken"),
  name: z.string().optional(),
});

export const insertProjectSchema = z.object({
  userId: z.string(),
  name: z.string().min(1, "Projektnamn krävs"),
  taxYear: z.number().int().min(2000).max(2100),
});

export const insertCoOwnerSchema = z.object({
  projectId: z.string(),
  name: z.string().min(1, "Namn krävs"),
  personalNumber: z.string().regex(
    /^\d{6,8}-\d{4}$/,
    "Format: YYYYMMDD-XXXX (Swedish) or XXXXXX-XXXX (International)"
  ),
  ownershipYears: z.record(z.string(), z.number().min(0).max(100)),
});

export const insertSieFileSchema = z.object({
  projectId: z.string(),
  filename: z.string(),
  content: z.string(),
  accounts: z.array(z.any()),
});

export const insertAdjustmentEntrySchema = z.object({
  accountNumber: z.string().min(1, "Kontonummer krävs"),
  description: z.string().min(1, "Beskrivning krävs"),
  debit: z.string().optional(),
  credit: z.string().optional(),
});

export const insertSruMappingSchema = z.object({
  accountNumber: z.string(),
  sruCode: z.string(),
  description: z.string(),
  isActive: z.boolean().optional(),
});

export const insertTaxRateSchema = z.object({
  taxYear: z.number().int(),
  stateLoanRate: z.string(),
  selfEmploymentTaxRate: z.string(),
  isActive: z.boolean().optional(),
});

// ─── Insert types ─────────────────────────────────────────────────────────────

export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type InsertCoOwner = z.infer<typeof insertCoOwnerSchema>;
export type InsertSieFile = z.infer<typeof insertSieFileSchema>;
export type InsertAdjustmentEntry = z.infer<typeof insertAdjustmentEntrySchema>;
export type InsertSruMapping = z.infer<typeof insertSruMappingSchema>;
export type InsertTaxRate = z.infer<typeof insertTaxRateSchema>;

// ─── Account interface for SIE parsing ───────────────────────────────────────

export interface Account {
  number: string;
  name: string;
  balance: number;
}

// ─── Account overview for adjustments table ──────────────────────────────────

export interface AccountOverview {
  accountNumber: string;
  name: string;
  openingBalance: number;
  adjustmentDebit: number;
  adjustmentCredit: number;
  adjustmentNet: number;
  existingAdjustments: number;
  finalBalance: number;
}

// ─── NE Form data structure ───────────────────────────────────────────────────

export interface NEFormData {
  income: number;
  expenses: number;
  depreciation: number;
  result: number;
  [key: string]: number;
}
