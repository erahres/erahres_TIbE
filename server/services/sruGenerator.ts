import { ProcessingResult, SruMapping, CoOwner } from "@shared/schema";

/**
 * Generates SRU files according to Skatteverket's technical specification (SKV 269).
 *
 * Correct SRU format for NE-bilaga:
 *   #BLANKETT NE
 *   #IDENTITET [personnummer] [Förnamn Efternamn]
 *   #UPPGIFT [SRU-kod] [värde]
 *   ...
 *   #BLANKETT SLUT
 *   (repeat per person)
 *   #FIL SLUT
 */
export class SruGenerator {
  static generateSruFile(
    results: ProcessingResult[],
    coOwners: CoOwner[],
    mappings: SruMapping[]
  ): string {
    const lines: string[] = [];

    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0'); // getMonth() is 0-indexed
    const dd = String(now.getDate()).padStart(2, '0');
    const generatedDate = `${yyyy}${mm}${dd}`;

    // One #BLANKETT NE block per co-owner
    for (const result of results) {
      const coOwner = coOwners.find(c => c.id === result.coOwnerId);
      if (!coOwner) continue;

      lines.push('#BLANKETT NE');
      // #IDENTITET [personnummer] [namn] [datum]
      // Personnummer kept with hyphen as-is (YYYYMMDD-XXXX or XXXXXX-XXXX)
      lines.push(`#IDENTITET ${coOwner.personalNumber} ${coOwner.name} ${generatedDate}`);
      lines.push(`#SYSTEMINFO "IbE Deklaration v1.0"`);

      const neData = result.neFormData as any;

      // Map NE-bilaga fields to SRU codes via the configured mappings.
      // Each mapping has a description that matches one of the neData keys.
      for (const mapping of mappings) {
        if (!mapping.isActive) continue;
        // Find the neData field whose name matches the mapping description
        const fieldKey = Object.keys(neData).find(
          k => k.toLowerCase() === mapping.description.toLowerCase()
        );
        const value = fieldKey !== undefined ? neData[fieldKey] : undefined;
        if (typeof value === 'number' && isFinite(value)) {
          lines.push(`#UPPGIFT ${mapping.sruCode} ${Math.round(value)}`);
        }
      }

      // Positiv räntefördelning (SRU-kod 801 per SKV 269 NE)
      const interestAllocation = parseFloat(result.interestAllocation ?? '0');
      if (interestAllocation > 0) {
        lines.push(`#UPPGIFT 801 ${Math.round(interestAllocation)}`);
      }

      // Avdrag för beräknade egenavgifter (SRU-kod 820 per SKV 269 NE)
      const selfEmploymentDeduction = parseFloat(result.selfEmploymentTaxDeduction ?? '0');
      if (selfEmploymentDeduction > 0) {
        lines.push(`#UPPGIFT 820 ${Math.round(selfEmploymentDeduction)}`);
      }

      lines.push('#BLANKETT SLUT');
    }

    lines.push('#FIL SLUT');

    return lines.join('\n') + '\n';
  }
}
