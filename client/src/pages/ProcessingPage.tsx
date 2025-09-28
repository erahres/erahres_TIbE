import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import ProgressIndicator from "@/components/layout/ProgressIndicator";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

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

export default function ProcessingPage() {
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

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

  const formatCurrency = (amount: string | number) => {
    const value = typeof amount === 'string' ? parseFloat(amount) : amount;
    return new Intl.NumberFormat('sv-SE', {
      style: 'currency',
      currency: 'SEK',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const getCoOwnerName = (coOwnerId: string) => {
    const coOwner = coOwners.find(co => co.id === coOwnerId);
    return coOwner?.name || 'Okänd delägare';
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

      {/* Processing Results */}
      {(hasResults || resultsLoading) && (
        <Card>
          <CardHeader>
            <CardTitle>Bearbetningsresultat</CardTitle>
          </CardHeader>
          <CardContent>
            {resultsLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => (
                  <div key={i} className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-6">
                {results.map((result) => (
                  <div 
                    key={result.id} 
                    className="p-4 border border-border rounded-lg"
                    data-testid={`result-${result.coOwnerId}`}
                  >
                    <h4 className="font-medium text-foreground mb-3">
                      {getCoOwnerName(result.coOwnerId)}
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* NE Form Data */}
                      <div className="space-y-2">
                        <div className="text-sm font-medium text-muted-foreground">NE-bilaga</div>
                        <div className="space-y-1 text-sm">
                          <div className="flex justify-between">
                            <span>Intäkter:</span>
                            <span className="font-mono">{formatCurrency(result.neFormData.income)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Kostnader:</span>
                            <span className="font-mono">{formatCurrency(result.neFormData.expenses)}</span>
                          </div>
                          <div className="flex justify-between border-t pt-1 font-medium">
                            <span>Resultat:</span>
                            <span className="font-mono">{formatCurrency(result.neFormData.result)}</span>
                          </div>
                        </div>
                      </div>
                      
                      {/* Capital & Interest */}
                      <div className="space-y-2">
                        <div className="text-sm font-medium text-muted-foreground">Kapital & Ränta</div>
                        <div className="space-y-1 text-sm">
                          <div className="flex justify-between">
                            <span>Kapitalunderlag:</span>
                            <span className="font-mono">{formatCurrency(result.capitalBase)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Räntefördelning:</span>
                            <span className="font-mono">{formatCurrency(result.interestAllocation)}</span>
                          </div>
                        </div>
                      </div>
                      
                      {/* Tax Deduction */}
                      <div className="space-y-2">
                        <div className="text-sm font-medium text-muted-foreground">Avdrag</div>
                        <div className="space-y-1 text-sm">
                          <div className="flex justify-between">
                            <span>Egenavgifter:</span>
                            <span className="font-mono">{formatCurrency(result.selfEmploymentTaxDeduction)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                
                {/* Summary */}
                <div className="pt-4 border-t border-border">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
                    <div>
                      <div className="text-2xl font-bold text-foreground">
                        {formatCurrency(results.reduce((sum, r) => sum + r.neFormData.result, 0))}
                      </div>
                      <div className="text-xs text-muted-foreground">Totalt resultat</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-foreground">
                        {formatCurrency(results.reduce((sum, r) => sum + parseFloat(r.capitalBase), 0))}
                      </div>
                      <div className="text-xs text-muted-foreground">Totalt kapitalunderlag</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-foreground">
                        {formatCurrency(results.reduce((sum, r) => sum + parseFloat(r.interestAllocation), 0))}
                      </div>
                      <div className="text-xs text-muted-foreground">Total räntefördelning</div>
                    </div>
                  </div>
                </div>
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
