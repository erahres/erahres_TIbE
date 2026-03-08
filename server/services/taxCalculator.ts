import { CoOwner, ProcessingResult, Account, NEFormData } from "@shared/schema";

export class TaxCalculator {
  /**
   * Kapitalunderlag för positiv räntefördelning (NE-bilagan §4.1).
   *
   * Korrekt formel per Skatteverkets regler:
   *   Kapitalunderlag = Tillgångar (konto 1xxx, IB) - Skulder (konto 2xxx, IB)
   *
   * Tillgångar (1xxx) har positivt saldo i normalfallet (debet).
   * Skulder/eget kapital (2xxx) har positivt saldo = kredit = skuld, ska subtraheras.
   *
   * Kapitalunderlaget används bara om det är positivt (positiv räntefördelning).
   */
  static calculateCapitalBase(accounts: Account[]): number {
    const assets = accounts
      .filter(acc => acc.number.startsWith('1'))
      .reduce((sum, acc) => sum + acc.balance, 0);

    const liabilities = accounts
      .filter(acc => acc.number.startsWith('2'))
      .reduce((sum, acc) => sum + acc.balance, 0);

    // Only positive capital base gives right to interest allocation
    return Math.max(0, assets - liabilities);
  }

  static calculateInterestAllocation(
    capitalBase: number,
    ownershipPercentage: number,
    stateLoanRate: number
  ): number {
    const ownerCapital = capitalBase * (ownershipPercentage / 100);
    return Math.max(0, ownerCapital * (stateLoanRate / 100));
  }

  /**
   * Schablonavdrag för egenavgifter per Skatteverkets regler.
   * Avdraget beräknas som: resultat × 25% (schablonavdrag för egenavgifter).
   * Det faktiska avdraget är sedan egenavgiftssatsen × (resultat - schablonavdrag).
   *
   * Förenklat avdrag som visas i NE-bilagan = resultat × 20% (standard schablonavdrag).
   */
  static calculateSelfEmploymentTaxDeduction(
    result: number,
    ownershipPercentage: number,
    selfEmploymentTaxRate: number
  ): number {
    if (result <= 0) return 0;

    const ownerResult = result * (ownershipPercentage / 100);
    // Schablonavdrag: 25% av inkomsten som underlag för egenavgifter
    const schablon = ownerResult * 0.25;
    const taxBase = ownerResult - schablon;
    const calculatedDeduction = taxBase * (selfEmploymentTaxRate / 100);

    return Math.max(0, calculatedDeduction);
  }

  static distributeResults(
    accounts: Account[],
    adjustments: Array<{ accountNumber: string; debit: number; credit: number }>,
    coOwners: (CoOwner & { ownershipPercentage: string })[],
    stateLoanRate: number,
    selfEmploymentTaxRate: number
  ): ProcessingResult[] {
    const adjustedAccounts = this.applyAdjustments(accounts, adjustments);

    // Rörelseintäkter: konto 3xxx
    const incomeAccounts = adjustedAccounts.filter(acc => acc.number.startsWith('3'));
    // Rörelsekostnader exkl. avskrivningar: konto 4xxx-7xxx (exkl. 77xx-78xx)
    const expenseAccounts = adjustedAccounts.filter(acc =>
      (acc.number.startsWith('4') ||
       acc.number.startsWith('5') ||
       acc.number.startsWith('6') ||
       acc.number.startsWith('7')) &&
      !acc.number.startsWith('77') &&
      !acc.number.startsWith('78')
    );
    // Av- och nedskrivningar: konto 77xx-78xx (separat rad i NE-bilagan)
    const depreciationAccounts = adjustedAccounts.filter(acc =>
      acc.number.startsWith('77') || acc.number.startsWith('78')
    );

    // Intäkter är kreditposter (negativt saldo i SIE), abs() ger positivt belopp
    const totalIncome = Math.abs(incomeAccounts.reduce((sum, acc) => sum + acc.balance, 0));
    const totalExpenses = expenseAccounts.reduce((sum, acc) => sum + acc.balance, 0);
    const totalDepreciation = depreciationAccounts.reduce((sum, acc) => sum + acc.balance, 0);
    const totalResult = totalIncome - totalExpenses - totalDepreciation;

    const capitalBase = this.calculateCapitalBase(adjustedAccounts);

    const results: ProcessingResult[] = [];

    for (const coOwner of coOwners) {
      const ownershipPercent = parseFloat(coOwner.ownershipPercentage);

      const neFormData: NEFormData = {
        income: totalIncome * (ownershipPercent / 100),
        expenses: totalExpenses * (ownershipPercent / 100),
        depreciation: totalDepreciation * (ownershipPercent / 100),
        result: totalResult * (ownershipPercent / 100)
      };

      const ownerCapitalBase = capitalBase * (ownershipPercent / 100);
      const interestAllocation = this.calculateInterestAllocation(capitalBase, ownershipPercent, stateLoanRate);
      const selfEmploymentTaxDeduction = this.calculateSelfEmploymentTaxDeduction(
        totalResult,
        ownershipPercent,
        selfEmploymentTaxRate
      );

      results.push({
        projectId: coOwner.projectId,
        coOwnerId: coOwner.id,
        neFormData,
        capitalBase: ownerCapitalBase.toString(),
        interestAllocation: interestAllocation.toString(),
        selfEmploymentTaxDeduction: selfEmploymentTaxDeduction.toString()
      } as any);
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
