import { Account } from "@shared/schema";

export class SieParser {
  static parseSie4File(content: string): Account[] {
    const lines = content.split('\n').map(line => line.trim());
    const accounts: Account[] = [];
    const accountBalances = new Map<string, { name: string, balance: number }>();

    for (const line of lines) {
      if (line.startsWith('#KONTO ')) {
        // Parse account definition: #KONTO kontonr "kontonamn"
        const match = line.match(/#KONTO\s+(\d+)\s+"([^"]+)"/);
        if (match) {
          const [, number, name] = match;
          accountBalances.set(number, { name, balance: 0 });
        }
      } else if (line.startsWith('#IB ')) {
        // Parse initial balance: #IB årsnr kontonr saldo
        const parts = line.split(/\s+/);
        if (parts.length >= 4) {
          const accountNumber = parts[2];
          const balance = parseFloat(parts[3]);
          const existing = accountBalances.get(accountNumber);
          if (existing) {
            accountBalances.set(accountNumber, { ...existing, balance });
          }
        }
      } else if (line.startsWith('#UB ')) {
        // Parse final balance: #UB årsnr kontonr saldo
        const parts = line.split(/\s+/);
        if (parts.length >= 4) {
          const accountNumber = parts[2];
          const balance = parseFloat(parts[3]);
          const existing = accountBalances.get(accountNumber);
          if (existing) {
            accountBalances.set(accountNumber, { ...existing, balance });
          }
        }
      } else if (line.startsWith('#RES ')) {
        // Parse result balance: #RES årsnr kontonr saldo
        const parts = line.split(/\s+/);
        if (parts.length >= 4) {
          const accountNumber = parts[2];
          const balance = parseFloat(parts[3]);
          const existing = accountBalances.get(accountNumber);
          if (existing) {
            accountBalances.set(accountNumber, { ...existing, balance });
          }
        }
      }
    }

    // Convert to Account array
    accountBalances.forEach((data, number) => {
      accounts.push({
        number,
        name: data.name,
        balance: data.balance
      });
    });

    return accounts.sort((a, b) => a.number.localeCompare(b.number));
  }

  static validateSie4Format(content: string): boolean {
    const lines = content.split('\n');
    
    // Check for required SIE4 headers
    // FORMAT can be SIE, PC8, or other valid SIE format identifiers
    const hasFormat = lines.some(line => {
      const trimmed = line.trim();
      return trimmed.startsWith('#FORMAT SIE') || 
             trimmed.startsWith('#FORMAT PC8') ||
             trimmed.startsWith('#FORMAT');
    });
    const hasProgram = lines.some(line => line.trim().startsWith('#PROGRAM'));
    const hasSieType = lines.some(line => line.trim().startsWith('#SIETYP'));
    
    // Debug logging
    console.log('SIE4 Validation Debug:');
    console.log('Lines found:', lines.slice(0, 10).map(l => l.trim()));
    console.log('Has FORMAT:', hasFormat);
    console.log('Has PROGRAM:', hasProgram);
    console.log('Has SIETYP:', hasSieType);
    console.log('Validation result:', hasFormat && hasProgram && hasSieType);
    
    return hasFormat && hasProgram && hasSieType;
  }
}
