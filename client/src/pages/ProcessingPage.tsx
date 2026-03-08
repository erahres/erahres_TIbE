import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ProgressIndicator from "@/components/layout/ProgressIndicator";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import { formatCurrency } from "@/lib/format";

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
  ownershipYears: Record<string, number>;
}

interface Project {
  id: string;
  taxYear: number;
  name: string;
}

export default function ProcessingPage() {
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: project } = useQuery<Project>({
    queryKey: ['/api/project'],
  });

  const { data: coOwners = [] } = useQuery<CoOwner[]>({
    queryKey: ['/api/co-owners'],
  });

  const { data: results = [], isLoading: resultsLoading } = useQuery<ProcessingResult[]>({
    queryKey: ['/api/results'],
  });

  const processMutation = useMutation({
    mutationFn: async () => {
      setIsProcessing(true);
      const response = await apiRequest("POST", "/api/process", {});
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/results'] });
      setIsProcessing(false);
      toast({
        title: "Bearbetning slutförd",
        description: `Resultat beräknat för ${data.length} delägare`,
      });
    },
    onError: (error: any) => {
      setIsProcessing(false);
      toast({
        title: "Bearbetning misslyckades",
        description: error.message || "Ett fel uppstod vid bearbetning",
        variant: "destructive",
      });
    },
  });

  const handleProcess = () => {
    processMutation.mutate();
  };

  const getCoOwnerInfo = (coOwnerId: string) => {
    const coOwner = coOwners.find(co => co.id === coOwnerId);
    if (!coOwner || !project) {
      return { name: 'Okänd delägare', ownership: 0 };
    }
    const ownership = coOwner.ownershipYears[project.taxYear.toString()] || 0;
    return { name: coOwner.name, ownership };
  };

  const progressSteps = [
    { number: 1, label: "Delägare", isCompleted: true },
    { number: 2, label: "Import", isCompleted: true },
    { number: 3, label: "Justering", isCompleted: true },
    { number: 4, label: "Bearbetning", isActive: true },
  ];

  const hasResults = results.length > 0;

  return (
    <div className="space-y-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Bearbetning & Fördelning</h1>
        <p className="text-muted-foreground">
          Bearbeta data och fördela resultat per delägare
        </p>
      </div>

      <ProgressIndicator steps={progressSteps} />

      {/* Processing Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Kör bearbetning</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex items-center space-x-4">
              <Button
                onClick={handleProcess}
                disabled={isProcessing || processMutation.isPending}
                size="lg"
                data-testid="button-process"
              >
                {isProcessing ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Bearbetar...
                  </>
                ) : (
                  <>
                    <i className="fas fa-calculator mr-2"></i>
                    Starta bearbetning
                  </>
                )}
              </Button>
              
              {hasResults && (
                <Badge variant="secondary">
                  <i className="fas fa-check mr-1"></i>
                  Resultat finns tillgängliga
                </Badge>
              )}
            </div>
            
            <div className="text-sm text-muted-foreground">
              <p>Bearbetningen kommer att:</p>
              <ul className="list-disc ml-5 mt-2 space-y-1">
                <li>Applicera justeringar från bokslutsverifikat</li>
                <li>Beräkna kapitalunderlag för räntefördelning</li>
                <li>Fördela resultat per delägare</li>
                <li>Beräkna positiv räntefördelning</li>
                <li>Beräkna schablonavdrag för egenavgifter</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Processing Results - NE-bilaga Table */}
      {(hasResults || resultsLoading) && (
        <Card>
          <CardHeader>
            <CardTitle>NE-bilagor per delägare</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Alla fält från NE-bilagan uppställda för varje delägare
            </p>
          </CardHeader>
          <CardContent>
            {resultsLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="font-semibold">Delägare<br/><span className="text-xs font-normal text-muted-foreground">(Ägarandel)</span></TableHead>
                      <TableHead className="text-right font-semibold">Summa intäkter<br/><span className="text-xs font-normal text-muted-foreground">NE – Intäkter (R1–R3)</span></TableHead>
                      <TableHead className="text-right font-semibold">Övriga kostnader<br/><span className="text-xs font-normal text-muted-foreground">NE – Kostnader exkl. avskr.</span></TableHead>
                      <TableHead className="text-right font-semibold">Avskrivningar<br/><span className="text-xs font-normal text-muted-foreground">NE – Av- och nedskrivningar (R10)</span></TableHead>
                      <TableHead className="text-right font-semibold bg-muted/30">Resultat<br/><span className="text-xs font-normal text-muted-foreground">NE – Rörelseresultat</span></TableHead>
                      <TableHead className="text-right font-semibold">Kapitalunderlag<br/><span className="text-xs font-normal text-muted-foreground">NE – Kapitalunderlag räntefördelning</span></TableHead>
                      <TableHead className="text-right font-semibold">Positiv räntefördelning<br/><span className="text-xs font-normal text-muted-foreground">NE – Räntefördelning till inkomst</span></TableHead>
                      <TableHead className="text-right font-semibold">Avdrag egenavgifter<br/><span className="text-xs font-normal text-muted-foreground">NE – Schablonavdrag egenavgifter</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {results.map((result) => {
                      const { name, ownership } = getCoOwnerInfo(result.coOwnerId);
                      return (
                        <TableRow key={result.id} data-testid={`result-${result.coOwnerId}`}>
                          <TableCell className="font-medium">
                            <div>
                              <div>{name}</div>
                              <div className="text-xs text-muted-foreground">
                                {ownership.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {formatCurrency(result.neFormData.income)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {formatCurrency(result.neFormData.expenses)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {formatCurrency(result.neFormData.depreciation)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm font-semibold bg-muted/30">
                            {formatCurrency(result.neFormData.result)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {formatCurrency(result.capitalBase)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {formatCurrency(result.interestAllocation)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {formatCurrency(result.selfEmploymentTaxDeduction)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    
                    {/* Summary Row */}
                    <TableRow className="font-semibold bg-muted/50">
                      <TableCell>Totalt</TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatCurrency(results.reduce((sum, r) => sum + r.neFormData.income, 0))}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatCurrency(results.reduce((sum, r) => sum + r.neFormData.expenses, 0))}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatCurrency(results.reduce((sum, r) => sum + r.neFormData.depreciation, 0))}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm bg-muted">
                        {formatCurrency(results.reduce((sum, r) => sum + r.neFormData.result, 0))}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatCurrency(results.reduce((sum, r) => sum + Number(r.capitalBase), 0))}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatCurrency(results.reduce((sum, r) => sum + Number(r.interestAllocation), 0))}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatCurrency(results.reduce((sum, r) => sum + Number(r.selfEmploymentTaxDeduction), 0))}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Link href="/adjustments">
          <Button variant="ghost" data-testid="button-back">
            <i className="fas fa-arrow-left mr-2"></i>
            Tillbaka
          </Button>
        </Link>
        
        <div className="flex items-center space-x-3">
          <Link href="/review">
            <Button
              disabled={!hasResults}
              data-testid="button-next"
            >
              Nästa: Granskning
              <i className="fas fa-arrow-right ml-2"></i>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
