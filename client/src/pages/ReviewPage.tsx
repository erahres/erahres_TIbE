import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ProgressIndicator from "@/components/layout/ProgressIndicator";
import { Link } from "wouter";
import { CheckCircle, XCircle, AlertTriangle, Info } from "lucide-react";

interface ProcessingResult {
  id: string;
  coOwnerId: string;
  neFormData: {
    income: number;
    expenses: number;
    depreciation: number;
    result: number;
  };
  capitalBase: string;
  interestAllocation: string;
  selfEmploymentTaxDeduction: string;
}

interface CoOwner {
  id: string;
  name: string;
  personalNumber: string;
  ownershipPercentage: string;
}

function ValidationStatus({ coOwners, results }: { coOwners: CoOwner[]; results: ProcessingResult[] }) {
  const totalOwnership = coOwners.reduce((sum, o) => sum + parseFloat(o.ownershipPercentage || "0"), 0);
  const allHaveResults = coOwners.length > 0 && coOwners.every(o => results.some(r => r.coOwnerId === o.id));
  const ownershipOk = Math.abs(totalOwnership - 100) < 0.1;
  const hasCalculations = results.length > 0;
  const allReady = allHaveResults && ownershipOk && hasCalculations;

  const checks = [
    {
      ok: allHaveResults,
      label: "Alla delägare har beräknade resultat",
      warn: !allHaveResults && coOwners.length > 0 ? "Kör bearbetning på nytt" : undefined,
    },
    {
      ok: ownershipOk,
      label: `Ägarandelar summerar till 100% (${totalOwnership.toFixed(2)}%)`,
      warn: !ownershipOk ? `Skillnad: ${(totalOwnership - 100).toFixed(2)}% — justera i Delägare` : undefined,
    },
    {
      ok: hasCalculations,
      label: "Räntefördelning och egenavgifter beräknade",
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Valideringsstatus</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {checks.map((c, i) => (
            <div key={i} className={`flex items-start space-x-2 ${c.ok ? "text-green-600" : "text-destructive"}`}>
              {c.ok ? <CheckCircle className="w-4 h-4 mt-0.5 shrink-0" /> : <XCircle className="w-4 h-4 mt-0.5 shrink-0" />}
              <div>
                <span className="text-sm font-medium">{c.label}</span>
                {c.warn && <p className="text-xs mt-0.5 opacity-80">{c.warn}</p>}
              </div>
            </div>
          ))}

          <div className={`mt-4 p-3 rounded-md border ${allReady ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-800" : "bg-orange-50 border-orange-200 dark:bg-orange-950/20 dark:border-orange-800"}`}>
            <div className="flex items-center space-x-2">
              {allReady ? (
                <>
                  <Info className="w-4 h-4 text-green-600 shrink-0" />
                  <span className="text-sm font-medium text-green-700 dark:text-green-400">
                    Data är redo för SRU-export till Skatteverket
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0" />
                  <span className="text-sm font-medium text-orange-700 dark:text-orange-400">
                    Åtgärda varningarna ovan innan export
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function ReviewPage() {
  const { data: coOwners = [], isLoading: coOwnersLoading } = useQuery<CoOwner[]>({
    queryKey: ['/api/co-owners'],
  });

  const { data: results = [], isLoading: resultsLoading } = useQuery<ProcessingResult[]>({
    queryKey: ['/api/results'],
  });

  const formatCurrency = (amount: string | number) => {
    const value = typeof amount === 'string' ? parseFloat(amount) : amount;
    return new Intl.NumberFormat('sv-SE', {
      style: 'currency',
      currency: 'SEK',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const getResultForOwner = (coOwnerId: string) => {
    return results.find(result => result.coOwnerId === coOwnerId);
  };

  const progressSteps = [
    { number: 1, label: "Delägare", isCompleted: true },
    { number: 2, label: "Import", isCompleted: true },
    { number: 3, label: "Justering", isCompleted: true },
    { number: 4, label: "Granskning", isActive: true },
  ];

  const neFormFields = [
    { key: 'income', label: 'Intäkter från näringsverksamhet' },
    { key: 'expenses', label: 'Kostnader för näringsverksamhet' },
    { key: 'depreciation', label: 'Avskrivningar' },
    { key: 'result', label: 'Resultat före räntefördelning' },
  ];

  const additionalFields = [
    { key: 'capitalBase', label: 'Kapitalunderlag' },
    { key: 'interestAllocation', label: 'Positiv räntefördelning' },
    { key: 'selfEmploymentTaxDeduction', label: 'Schablonavdrag egenavgifter' },
  ];

  const isLoading = coOwnersLoading || resultsLoading;
  const hasData = coOwners.length > 0 && results.length > 0;

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Granskning & Rapport</h1>
          <p className="text-muted-foreground">Laddar data för granskning...</p>
        </div>
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!hasData) {
    return (
      <div className="space-y-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Granskning & Rapport</h1>
          <p className="text-muted-foreground">
            Granska NE-bilagans data före export till Skatteverket
          </p>
        </div>

        <ProgressIndicator steps={progressSteps} />

        <Card>
          <CardContent className="p-8 text-center">
            <i className="fas fa-exclamation-triangle text-4xl text-muted-foreground mb-4"></i>
            <h3 className="text-lg font-medium text-foreground mb-2">Ingen data att granska</h3>
            <p className="text-muted-foreground mb-6">
              Du måste först köra bearbetningen för att generera data att granska.
            </p>
            <Link href="/processing">
              <Button data-testid="button-go-to-processing">
                <i className="fas fa-calculator mr-2"></i>
                Gå till bearbetning
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Granskning & Rapport</h1>
        <p className="text-muted-foreground">
          Granska NE-bilagans data före export till Skatteverket
        </p>
      </div>

      <ProgressIndicator steps={progressSteps} />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Delägare</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground" data-testid="text-total-owners">
              {coOwners.length}
            </div>
            <div className="text-xs text-muted-foreground">Registrerade delägare</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Totalt resultat</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground" data-testid="text-total-result">
              {formatCurrency(results.reduce((sum, r) => sum + r.neFormData.result, 0))}
            </div>
            <div className="text-xs text-muted-foreground">Före räntefördelning</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Kapitalunderlag</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground" data-testid="text-total-capital">
              {formatCurrency(results.reduce((sum, r) => sum + parseFloat(r.capitalBase), 0))}
            </div>
            <div className="text-xs text-muted-foreground">För ränteberäkning</div>
          </CardContent>
        </Card>
      </div>

      {/* NE Form Review Table */}
      <Card>
        <CardHeader>
          <CardTitle>NE-bilaga fördelning per delägare</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-64">Fält</TableHead>
                  {coOwners.map((owner) => (
                    <TableHead key={owner.id} className="text-center min-w-32">
                      <div className="space-y-1">
                        <div className="font-medium">{owner.name}</div>
                        <div className="text-xs text-muted-foreground font-normal">
                          {parseFloat(owner.ownershipPercentage).toFixed(1)}%
                        </div>
                      </div>
                    </TableHead>
                  ))}
                  <TableHead className="text-center">Totalt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {neFormFields.map((field) => (
                  <TableRow key={field.key} data-testid={`row-${field.key}`}>
                    <TableCell className="font-medium">{field.label}</TableCell>
                    {coOwners.map((owner) => {
                      const result = getResultForOwner(owner.id);
                      const value = result?.neFormData[field.key as keyof typeof result.neFormData] || 0;
                      return (
                        <TableCell key={owner.id} className="text-center font-mono">
                          {formatCurrency(value)}
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-center font-mono font-medium">
                      {formatCurrency(
                        coOwners.reduce((sum, owner) => {
                          const result = getResultForOwner(owner.id);
                          const value = result?.neFormData[field.key as keyof typeof result.neFormData] || 0;
                          return sum + value;
                        }, 0)
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                
                <TableRow className="border-t-2 border-border">
                  <TableCell colSpan={coOwners.length + 2} className="py-2"></TableCell>
                </TableRow>
                
                {additionalFields.map((field) => (
                  <TableRow key={field.key} data-testid={`row-${field.key}`}>
                    <TableCell className="font-medium">{field.label}</TableCell>
                    {coOwners.map((owner) => {
                      const result = getResultForOwner(owner.id);
                      const value = result ? parseFloat(result[field.key as keyof typeof result] as string) : 0;
                      return (
                        <TableCell key={owner.id} className="text-center font-mono">
                          {formatCurrency(value)}
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-center font-mono font-medium">
                      {formatCurrency(
                        coOwners.reduce((sum, owner) => {
                          const result = getResultForOwner(owner.id);
                          const value = result ? parseFloat(result[field.key as keyof typeof result] as string) : 0;
                          return sum + value;
                        }, 0)
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Validation Status */}
      <ValidationStatus coOwners={coOwners} results={results} />

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Link href="/processing">
          <Button variant="ghost" data-testid="button-back">
            <i className="fas fa-arrow-left mr-2"></i>
            Tillbaka
          </Button>
        </Link>
        
        <div className="flex items-center space-x-3">
          <Button variant="secondary" data-testid="button-print">
            <i className="fas fa-print mr-2"></i>
            Skriv ut rapport
          </Button>
          
          <Link href="/sru-export">
            <Button data-testid="button-next">
              Nästa: SRU Export
              <i className="fas fa-arrow-right ml-2"></i>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
