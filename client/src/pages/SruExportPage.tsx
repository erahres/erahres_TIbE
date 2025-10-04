import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import ProgressIndicator from "@/components/layout/ProgressIndicator";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import { formatPercent } from "@/lib/format";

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

interface Project {
  id: string;
  name: string;
  taxYear: number;
}

export default function SruExportPage() {
  const [isExporting, setIsExporting] = useState(false);
  const { toast } = useToast();

  const { data: project } = useQuery<Project>({
    queryKey: ['/api/project'],
  });

  const { data: coOwners = [], isLoading: coOwnersLoading } = useQuery<CoOwner[]>({
    queryKey: ['/api/co-owners'],
  });

  const { data: results = [], isLoading: resultsLoading } = useQuery<ProcessingResult[]>({
    queryKey: ['/api/results'],
  });

  const exportMutation = useMutation({
    mutationFn: async () => {
      setIsExporting(true);
      const response = await fetch('/api/sru-export');
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Export failed');
      }
      
      // Download the file
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = `deklaration_${project?.taxYear || new Date().getFullYear()}.sru`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      return true;
    },
    onSuccess: () => {
      setIsExporting(false);
      toast({
        title: "SRU-fil exporterad",
        description: "Filen har laddats ner och är redo för inlämning till Skatteverket",
      });
    },
    onError: (error: any) => {
      setIsExporting(false);
      toast({
        title: "Export misslyckades",
        description: error.message || "Kunde inte exportera SRU-filen",
        variant: "destructive",
      });
    },
  });

  const handleExport = () => {
    exportMutation.mutate();
  };

  const formatCurrency = (amount: string | number) => {
    const value = typeof amount === 'string' ? parseFloat(amount) : amount;
    return new Intl.NumberFormat('sv-SE', {
      style: 'currency',
      currency: 'SEK',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const progressSteps = [
    { number: 1, label: "Delägare", isCompleted: true },
    { number: 2, label: "Import", isCompleted: true },
    { number: 3, label: "Justering", isCompleted: true },
    { number: 4, label: "Export", isActive: true },
  ];

  const isLoading = coOwnersLoading || resultsLoading;
  const hasData = coOwners.length > 0 && results.length > 0;
  const canExport = hasData && !isExporting && !exportMutation.isPending;

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">SRU Export</h1>
          <p className="text-muted-foreground">Laddar exportdata...</p>
        </div>
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">SRU Export</h1>
        <p className="text-muted-foreground">
          Exportera SRU-fil för digital inlämning till Skatteverket
        </p>
      </div>

      <ProgressIndicator steps={progressSteps} />

      {!hasData ? (
        <Card>
          <CardContent className="p-8 text-center">
            <i className="fas fa-exclamation-triangle text-4xl text-muted-foreground mb-4"></i>
            <h3 className="text-lg font-medium text-foreground mb-2">Ingen exportdata tillgänglig</h3>
            <p className="text-muted-foreground mb-6">
              Du måste först slutföra bearbetningen för att kunna exportera SRU-filen.
            </p>
            <Link href="/processing">
              <Button data-testid="button-go-to-processing">
                <i className="fas fa-calculator mr-2"></i>
                Gå till bearbetning
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Export Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Beskattningsår</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground" data-testid="text-tax-year">
                  {project?.taxYear || new Date().getFullYear()}
                </div>
                <div className="text-xs text-muted-foreground">År för deklaration</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Antal delägare</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground" data-testid="text-owner-count">
                  {coOwners.length}
                </div>
                <div className="text-xs text-muted-foreground">I SRU-filen</div>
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
                <div className="text-xs text-muted-foreground">Att deklarera</div>
              </CardContent>
            </Card>
          </div>

          {/* Export Actions */}
          <Card>
            <CardHeader>
              <CardTitle>Exportera SRU-fil</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div className="flex items-start space-x-4">
                  <div className="flex-shrink-0">
                    <i className="fas fa-file-download text-3xl text-primary"></i>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-medium text-foreground mb-2">
                      SRU-fil för Skatteverket
                    </h3>
                    <p className="text-muted-foreground mb-4">
                      Filen kommer att innehålla NE-bilagor för alla {coOwners.length} delägare, 
                      formaterad enligt Skatteverkets standarder för digital inlämning.
                    </p>
                    
                    <div className="flex items-center space-x-4">
                      <Button
                        onClick={handleExport}
                        disabled={!canExport}
                        size="lg"
                        data-testid="button-export-sru"
                      >
                        {isExporting ? (
                          <>
                            <i className="fas fa-spinner fa-spin mr-2"></i>
                            Exporterar...
                          </>
                        ) : (
                          <>
                            <i className="fas fa-download mr-2"></i>
                            Exportera SRU-fil
                          </>
                        )}
                      </Button>
                      
                      <Badge variant="secondary">
                        <i className="fas fa-shield-alt mr-1"></i>
                        Säker export
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="border-t border-border pt-4">
                  <h4 className="font-medium text-foreground mb-3">Exportinnehåll:</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-check text-green-600 text-xs"></i>
                        <span>Delägaruppgifter (namn, personnummer)</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-check text-green-600 text-xs"></i>
                        <span>NE-bilaga data per delägare</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-check text-green-600 text-xs"></i>
                        <span>Resultatfördelning per ägarandel</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-check text-green-600 text-xs"></i>
                        <span>Positiv räntefördelning</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-check text-green-600 text-xs"></i>
                        <span>Schablonavdrag för egenavgifter</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-check text-green-600 text-xs"></i>
                        <span>SRU-formaterad enligt Skatteverkets krav</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Instructions */}
          <Card>
            <CardHeader>
              <CardTitle>Instruktioner för inlämning</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium">
                    1
                  </div>
                  <div>
                    <h4 className="font-medium text-foreground">Exportera SRU-filen</h4>
                    <p className="text-sm text-muted-foreground">
                      Klicka på "Exportera SRU-fil" för att ladda ner filen till din dator.
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium">
                    2
                  </div>
                  <div>
                    <h4 className="font-medium text-foreground">Logga in på Skatteverket</h4>
                    <p className="text-sm text-muted-foreground">
                      Gå till skatteverket.se och logga in med BankID eller Freja eID.
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium">
                    3
                  </div>
                  <div>
                    <h4 className="font-medium text-foreground">Ladda upp SRU-filen</h4>
                    <p className="text-sm text-muted-foreground">
                      Använd Skatteverkets tjänst för digital inlämning av näringsverksamhet.
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium">
                    4
                  </div>
                  <div>
                    <h4 className="font-medium text-foreground">Kontrollera och skicka in</h4>
                    <p className="text-sm text-muted-foreground">
                      Granska uppgifterna och skicka in deklarationen före deadline.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Co-owners Summary */}
          <Card>
            <CardHeader>
              <CardTitle>Delägare som inkluderas i exporten</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {coOwners.map((owner) => {
                  const result = results.find(r => r.coOwnerId === owner.id);
                  return (
                    <div 
                      key={owner.id} 
                      className="flex items-center justify-between p-3 bg-muted/50 rounded-md"
                      data-testid={`export-owner-${owner.id}`}
                    >
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                          <span className="text-sm font-medium text-primary">
                            {owner.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                          </span>
                        </div>
                        <div>
                          <div className="font-medium text-foreground">{owner.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {owner.personalNumber} • {formatPercent(parseFloat(owner.ownershipPercentage), 1)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-foreground">
                          {result ? formatCurrency(result.neFormData.result) : '-'}
                        </div>
                        <div className="text-xs text-muted-foreground">Resultat</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Link href="/review">
          <Button variant="ghost" data-testid="button-back">
            <i className="fas fa-arrow-left mr-2"></i>
            Tillbaka
          </Button>
        </Link>
        
        <div className="flex items-center space-x-3">
          <Link href="/co-owners">
            <Button variant="secondary" data-testid="button-new-project">
              <i className="fas fa-plus mr-2"></i>
              Nytt projekt
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
