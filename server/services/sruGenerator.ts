import { ProcessingResult, SruMapping, CoOwner } from "@shared/schema";

export class SruGenerator {
  static generateSruFile(
    results: ProcessingResult[],
    coOwners: CoOwner[],
    mappings: SruMapping[]
  ): string {
    let sruContent = '';
    
    // SRU file header
    sruContent += '#BLANKETT NE-1\n';
    sruContent += `#IDENTITET ${new Date().getFullYear().toString().slice(-2)}${new Date().getMonth().toString().padStart(2, '0')}${new Date().getDate().toString().padStart(2, '0')}\n`;
    sruContent += '#SYSTEMINFO "Skogsfastighet Deklaration v1.0"\n';
    
    for (const result of results) {
      const coOwner = coOwners.find(c => c.id === result.coOwnerId);
      if (!coOwner) continue;
      
      // Personal information
      sruContent += `#UPPGIFT ${this.formatPersonalNumber(coOwner.personalNumber)} 001 ${coOwner.name}\n`;
      sruContent += `#UPPGIFT ${this.formatPersonalNumber(coOwner.personalNumber)} 002 ${coOwner.personalNumber}\n`;
      
      // Financial data from NE form
      const neData = result.neFormData as any;
      for (const [field, value] of Object.entries(neData)) {
        const mapping = mappings.find(m => m.description.toLowerCase().includes(field.toLowerCase()));
        if (mapping && typeof value === 'number') {
          sruContent += `#UPPGIFT ${this.formatPersonalNumber(coOwner.personalNumber)} ${mapping.sruCode} ${Math.round(value)}\n`;
        }
      }
      
      // Interest allocation
      if (result.interestAllocation) {
        sruContent += `#UPPGIFT ${this.formatPersonalNumber(coOwner.personalNumber)} 710 ${Math.round(parseFloat(result.interestAllocation))}\n`;
      }
      
      // Self-employment tax deduction
      if (result.selfEmploymentTaxDeduction) {
        sruContent += `#UPPGIFT ${this.formatPersonalNumber(coOwner.personalNumber)} 720 ${Math.round(parseFloat(result.selfEmploymentTaxDeduction))}\n`;
      }
    }
    
    sruContent += '#SLUTPOST\n';
    return sruContent;
  }
  
  private static formatPersonalNumber(personalNumber: string): string {
    return personalNumber.replace('-', '');
  }
}
