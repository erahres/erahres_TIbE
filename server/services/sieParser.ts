import { Account } from "@shared/schema";

export class SieParser {
  static parseSie4File(content: string): Account[] {
    const lines = content.split('\n').map(line => line.trim());
    const accounts: Account[] = [];
    const accountBalances = new Map<string, { name: string, balance: number }>();

    for (const line of lines) {
      if (line.startsWith('#KONTO ')) {
        // Parse account definition: #KONTO kontonr "kontonamn" or #KONTO kontonr kontonamn
        // Handle both quoted and unquoted account names with proper UTF-8 support
        const quotedMatch = line.match(/#KONTO\s+(\d+)\s+"([^"]+)"/u);
        const unquotedMatch = line.match(/#KONTO\s+(\d+)\s+([^\r\n]+)/u);
        
        if (quotedMatch) {
          const [, number, name] = quotedMatch;
          // Ensure proper UTF-8 handling for Swedish characters
          const cleanName = name.trim().normalize('NFC');
          accountBalances.set(number, { name: cleanName, balance: 0 });
        } else if (unquotedMatch) {
          const [, number, name] = unquotedMatch;
          // Remove any trailing whitespace and normalize UTF-8
          const cleanName = name.trim().normalize('NFC');
          accountBalances.set(number, { name: cleanName, balance: 0 });
        }
      } else if (line.startsWith('#IB ')) {
        // Parse initial balance: #IB årsnr kontonr saldo
        const parts = line.split(/\s+/);
        if (parts.length >= 4) {
          const accountNumber = parts[2];
          // Handle Swedish decimal format (comma instead of dot)
          const balanceStr = parts[3].replace(',', '.');
          const balance = parseFloat(balanceStr);
          const existing = accountBalances.get(accountNumber);
          if (existing && !isNaN(balance)) {
            accountBalances.set(accountNumber, { ...existing, balance });
          }
        }
      } else if (line.startsWith('#UB ')) {
        // Parse final balance: #UB årsnr kontonr saldo
        const parts = line.split(/\s+/);
        if (parts.length >= 4) {
          const accountNumber = parts[2];
          // Handle Swedish decimal format (comma instead of dot)
          const balanceStr = parts[3].replace(',', '.');
          const balance = parseFloat(balanceStr);
          const existing = accountBalances.get(accountNumber);
          if (existing && !isNaN(balance)) {
            accountBalances.set(accountNumber, { ...existing, balance });
          }
        }
      } else if (line.startsWith('#RES ')) {
        // Parse result balance: #RES årsnr kontonr saldo
        const parts = line.split(/\s+/);
        if (parts.length >= 4) {
          const accountNumber = parts[2];
          // Handle Swedish decimal format (comma instead of dot)
          const balanceStr = parts[3].replace(',', '.');
          const balance = parseFloat(balanceStr);
          const existing = accountBalances.get(accountNumber);
          if (existing && !isNaN(balance)) {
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
    
    return hasSieType && sieIndicators >= 1;
  }
}
