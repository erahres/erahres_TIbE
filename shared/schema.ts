import { sql } from "drizzle-orm";
import { pgTable, text, varchar, decimal, integer, jsonb, timestamp, boolean, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").unique().notNull(),
  password: text("password").notNull(),
  email: text("email"),
  name: text("name"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projects = pgTable("projects", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: integer("user_id").references(() => users.id).notNull(),
  name: text("name").notNull(),
  taxYear: integer("tax_year").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const coOwners = pgTable("co_owners", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").references(() => projects.id).notNull(),
  name: text("name").notNull(),
  personalNumber: text("personal_number").notNull(),
  ownershipYears: jsonb("ownership_years").notNull(), // { "2024": 33.33, "2023": 30.00, ... }
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sieFiles = pgTable("sie_files", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").references(() => projects.id).notNull(),
  filename: text("filename").notNull(),
  content: text("content").notNull(),
  accounts: jsonb("accounts").notNull(), // Array of account objects
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
});

export const adjustmentEntries = pgTable("adjustment_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").references(() => projects.id).notNull(),
  accountNumber: text("account_number").notNull(),
  description: text("description").notNull(),
  debit: decimal("debit", { precision: 12, scale: 2 }).default("0"),
  credit: decimal("credit", { precision: 12, scale: 2 }).default("0"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const processingResults = pgTable("processing_results", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").references(() => projects.id).notNull(),
  coOwnerId: varchar("co_owner_id").references(() => coOwners.id).notNull(),
  neFormData: jsonb("ne_form_data").notNull(), // NE bilaga data
  capitalBase: decimal("capital_base", { precision: 12, scale: 2 }),
  interestAllocation: decimal("interest_allocation", { precision: 12, scale: 2 }),
  selfEmploymentTaxDeduction: decimal("self_employment_tax_deduction", { precision: 12, scale: 2 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sruMappings = pgTable("sru_mappings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  accountNumber: text("account_number").notNull(),
  sruCode: text("sru_code").notNull(),
  description: text("description").notNull(),
  isActive: boolean("is_active").default(true),
});

export const taxRates = pgTable("tax_rates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  taxYear: integer("tax_year").notNull(),
  stateLoanRate: decimal("state_loan_rate", { precision: 6, scale: 4 }).notNull(),
  selfEmploymentTaxRate: decimal("self_employment_tax_rate", { precision: 6, scale: 2 }).notNull(),
  isActive: boolean("is_active").default(true),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: integer("user_id").references(() => users.id).notNull(),
  token: varchar("token", { length: 64 }).unique().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  used: boolean("used").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
});

export const insertProjectSchema = createInsertSchema(projects).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertCoOwnerSchema = createInsertSchema(coOwners).omit({
  id: true,
  createdAt: true,
}).extend({
  ownershipYears: z.record(z.string(), z.number().min(0).max(100)),
  personalNumber: z.string().regex(/^\d{6,8}-\d{4}$/, "Format: YYYYMMDD-XXXX (Swedish) or XXXXXX-XXXX (International)"),
});

export const insertSieFileSchema = createInsertSchema(sieFiles).omit({
  id: true,
  uploadedAt: true,
});

export const insertAdjustmentEntrySchema = createInsertSchema(adjustmentEntries).omit({
  id: true,
  projectId: true, // Client doesn't send projectId, backend adds it
  createdAt: true,
});

export const insertSruMappingSchema = createInsertSchema(sruMappings).omit({
  id: true,
});

export const insertTaxRateSchema = createInsertSchema(taxRates).omit({
  id: true,
});

export const insertPasswordResetTokenSchema = createInsertSchema(passwordResetTokens).omit({
  id: true,
  createdAt: true,
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type PublicUser = Omit<User, 'password'>;
export type Project = typeof projects.$inferSelect;
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type CoOwner = typeof coOwners.$inferSelect;
export type InsertCoOwner = z.infer<typeof insertCoOwnerSchema>;
export type SieFile = typeof sieFiles.$inferSelect;
export type InsertSieFile = z.infer<typeof insertSieFileSchema>;
export type AdjustmentEntry = typeof adjustmentEntries.$inferSelect;
export type InsertAdjustmentEntry = z.infer<typeof insertAdjustmentEntrySchema>;
export type ProcessingResult = typeof processingResults.$inferSelect;
export type SruMapping = typeof sruMappings.$inferSelect;
export type InsertSruMapping = z.infer<typeof insertSruMappingSchema>;
export type TaxRate = typeof taxRates.$inferSelect;
export type InsertTaxRate = z.infer<typeof insertTaxRateSchema>;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type InsertPasswordResetToken = z.infer<typeof insertPasswordResetTokenSchema>;

// Account interface for SIE parsing
export interface Account {
  number: string;
  name: string;
  balance: number;
}

// Account overview for adjustments table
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

// NE Form data structure
export interface NEFormData {
  income: number;
  expenses: number;
  depreciation: number;
  result: number;
  [key: string]: number;
}
