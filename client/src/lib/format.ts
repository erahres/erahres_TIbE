/**
 * Formaterar nummer enligt svenska standarder
 * - Tusentalsavgränsare: mellanslag
 * - Decimaltecken: komma
 */

/**
 * Formaterar ett tal med svenska inställningar
 * @param value - Talet som ska formateras
 * @param decimals - Antal decimaler (standard: 2)
 * @returns Formaterad sträng
 */
export function formatNumber(value: number | undefined | null, decimals: number = 2): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '-';
  }

  return value.toLocaleString('sv-SE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Formaterar ett tal som procent (med %-tecken)
 * @param value - Talet som ska formateras (0-100)
 * @param decimals - Antal decimaler (standard: 2)
 * @returns Formaterad sträng med %-tecken
 */
export function formatPercent(value: number | undefined | null, decimals: number = 2): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '-';
  }

  return `${value.toLocaleString('sv-SE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} %`;
}

/**
 * Formaterar ett belopp som svenska kronor
 * @param value - Beloppet som ska formateras
 * @param decimals - Antal decimaler (standard: 2)
 * @returns Formaterad sträng med kr
 */
export function formatCurrency(value: number | undefined | null, decimals: number = 2): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '-';
  }

  return `${value.toLocaleString('sv-SE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} kr`;
}

/**
 * Parsear en sträng med svenska format till nummer
 * @param value - Strängen som ska parsas
 * @returns Talet eller null om ogiltigt
 */
export function parseSwedishNumber(value: string): number | null {
  if (!value || value.trim() === '') {
    return null;
  }

  // Ta bort mellanslag (tusentalsavgränsare)
  // Ersätt komma med punkt för parsing
  const normalized = value
    .replace(/\s/g, '')
    .replace(',', '.');

  const parsed = parseFloat(normalized);
  return isNaN(parsed) ? null : parsed;
}
