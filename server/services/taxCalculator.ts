import { CoOwner, ProcessingResult, Account, NEFormData } from "@shared/schema";

export class TaxCalculator {
  static calculateCapitalBase(accounts: Account[]): number {
    // Calculate capital base for interest allocation
    // This is a simplified calculation - in reality this would be more complex
    const assetAccounts = accounts.filter(acc => 
      acc.number.startsWith('1') || acc.number.startsWith('2')
    );
    
    return assetAccounts.reduce((sum, acc) => sum + Math.max(0, acc.balance), 0);
  }

  static calculateInterestAllocation(
    capitalBase: number, 
    ownershipPercentage: number, 
    stateLoanRate: number
  ): number {
    const ownerCapital = capitalBase * (ownershipPercentage / 100);
    return ownerCapital * (stateLoanRate / 100);
  }

  static calculateSelfEmploymentTaxDeduction(
    result: number,
    ownershipPercentage: number,
    selfEmploymentTaxRate: number
  ): number {
    if (result <= 0) return 0;
    
    const ownerResult = result * (ownershipPercentage / 100);
    const maxDeduction = 50000; // SEK per year
    const calculatedDeduction = ownerResult * (selfEmploymentTaxRate / 100);
    
    return Math.min(calculatedDeduction, maxDeduction);
  }

  static distributeResults(
    accounts: Account[],
    adjustments: Array<{ accountNumber: string; debit: number; credit: number }>,
    coOwners: CoOwner[],
    stateLoanRate: number,
    selfEmploymentTaxRate: number
  ): ProcessingResult[] {
    // Apply adjustments to accounts
    const adjustedAccounts = this.applyAdjustments(accounts, adjustments);
    
    // Calculate total result
    const incomeAccounts = adjustedAccounts.filter(acc => acc.number.startsWith('3'));
    const expenseAccounts = adjustedAccounts.filter(acc => acc.number.startsWith('4') || acc.number.startsWith('5') || acc.number.startsWith('6') || acc.number.startsWith('7'));
    
    const totalIncome = Math.abs(incomeAccounts.reduce((sum, acc) => sum + acc.balance, 0));
    const totalExpenses = expenseAccounts.reduce((sum, acc) => sum + acc.balance, 0);
    const totalResult = totalIncome - totalExpenses;
    
    // Calculate capital base
    const capitalBase = this.calculateCapitalBase(adjustedAccounts);
    
    const results: ProcessingResult[] = [];
    
    for (const coOwner of coOwners) {
      const ownershipPercent = parseFloat(coOwner.ownershipPercentage);
      
      const neFormData: NEFormData = {
        income: totalIncome * (ownershipPercent / 100),
        expenses: totalExpenses * (ownershipPercent / 100),
        depreciation: 0, // Would be calculated from specific accounts
        result: totalResult * (ownershipPercent / 100)
      };
      
      const ownerCapitalBase = capitalBase * (ownershipPercent / 100);
      const interestAllocation = this.calculateInterestAllocation(capitalBase, ownershipPercent, stateLoanRate);
      const selfEmploymentTaxDeduction = this.calculateSelfEmploymentTaxDeduction(totalResult, ownershipPercent, selfEmploymentTaxRate);
      
      results.push({
        id: '',
        projectId: coOwner.projectId,
        coOwnerId: coOwner.id,
        neFormData,
        capitalBase: ownerCapitalBase.toString(),
        interestAllocation: interestAllocation.toString(),
        selfEmploymentTaxDeduction: selfEmploymentTaxDeduction.toString(),
        createdAt: new Date()
      });
    }
    
    return results;
  }

  private static applyAdjustments(
    accounts: Account[],
    adjustments: Array<{ accountNumber: string; debit: number; credit: number }>
  ): Account[] {
    const adjustedAccounts = [...accounts];
    
    for (const adjustment of adjustments) {
      const accountIndex = adjustedAccounts.findIndex(acc => acc.number === adjustment.accountNumber);
      if (accountIndex !== -1) {
        adjustedAccounts[accountIndex] = {
          ...adjustedAccounts[accountIndex],
          balance: adjustedAccounts[accountIndex].balance + adjustment.debit - adjustment.credit
        };
      }
    }
    
    return adjustedAccounts;
  }
}
