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
    
    // More flexible validation for real-world SIE4 files
    // Check for at least one SIE4-specific header indicating this is a SIE file
    const hasSieType = lines.some(line => line.trim().startsWith('#SIETYP'));
    const hasProgram = lines.some(line => line.trim().startsWith('#PROGRAM'));
    const hasFormat = lines.some(line => line.trim().startsWith('#FORMAT'));
    const hasFlag = lines.some(line => line.trim().startsWith('#FLAGGA'));
    const hasOrgnr = lines.some(line => line.trim().startsWith('#ORGNR'));
    
    // A valid SIE4 file should have SIETYP and at least one other SIE-specific header
    const sieIndicators = [hasProgram, hasFormat, hasFlag, hasOrgnr].filter(Boolean).length;
    
    console.log('SIE4 Validation - hasSieType:', hasSieType, 'sieIndicators:', sieIndicators);
    console.log('First 10 lines:', lines.slice(0, 10));
    
    return hasSieType && sieIndicators >= 1;
  }
}
