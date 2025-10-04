import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { formatPercent } from "@/lib/format";

const taxRatesSchema = z.object({
  stateLoanRate: z.number().min(0, "Ränta kan inte vara negativ").max(50, "Ränta verkar för hög"),
  selfEmploymentTaxRate: z.number().min(0, "Skattesats kan inte vara negativ").max(100, "Skattesats kan inte överstiga 100%"),
});

type TaxRatesFormData = z.infer<typeof taxRatesSchema>;

interface TaxRate {
  id: string;
  taxYear: number;
  stateLoanRate: string;
  selfEmploymentTaxRate: string;
  isActive: boolean;
}

export default function TaxRatesPage() {
  const [selectedYear, setSelectedYear] = useState("2024");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: taxRates, isLoading } = useQuery<TaxRate>({
    queryKey: ['/api/tax-rates', selectedYear],
  });

  const form = useForm<TaxRatesFormData>({
    resolver: zodResolver(taxRatesSchema),
    defaultValues: {
      stateLoanRate: 0,
      selfEmploymentTaxRate: 0,
    },
  });

  // Update form when tax rates data changes
  useState(() => {
    if (taxRates) {
      form.reset({
        stateLoanRate: parseFloat(taxRates.stateLoanRate),
        selfEmploymentTaxRate: parseFloat(taxRates.selfEmploymentTaxRate),
      });
    }
  });

  const updateTaxRatesMutation = useMutation({
    mutationFn: async (data: TaxRatesFormData) => {
      // Convert numbers to strings for decimal fields
      const requestData = {
        stateLoanRate: data.stateLoanRate.toString(),
        selfEmploymentTaxRate: data.selfEmploymentTaxRate.toString(),
        taxYear: parseInt(selectedYear),
        isActive: true,
      };

      if (taxRates) {
        // Update existing tax rates
        const patchData = {
          stateLoanRate: data.stateLoanRate.toString(),
          selfEmploymentTaxRate: data.selfEmploymentTaxRate.toString(),
        };
        const response = await apiRequest("PATCH", `/api/tax-rates/${taxRates.id}`, patchData);
        return response.json();
      } else {
        // Create new tax rates for this year
        const response = await apiRequest("POST", `/api/tax-rates`, requestData);
        return response.json();
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/tax-rates', selectedYear] });
      toast({
        title: "Skattesatser uppdaterade",
        description: "Skattesatserna har sparats för det valda året",
      });
    },
    onError: () => {
      toast({
        title: "Fel",
        description: "Kunde inte uppdatera skattesatserna",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: TaxRatesFormData) => {
    updateTaxRatesMutation.mutate(data);
  };

  const availableYears = ["2024", "2023", "2022"];

  const officialRates: Record<string, { stateLoanRate: number; selfEmploymentTaxRate: number }> = {
    "2024": { stateLoanRate: 1.25, selfEmploymentTaxRate: 28.97 },
    "2023": { stateLoanRate: 1.75, selfEmploymentTaxRate: 28.97 },
    "2022": { stateLoanRate: 0.50, selfEmploymentTaxRate: 28.97 },
  };

  const getOfficialRates = (year: string) => {
    return officialRates[year as keyof typeof officialRates] || officialRates["2024"];
  };

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Skattesatser & Gränser</h1>
          <p className="text-muted-foreground">Laddar skattesatser...</p>
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Skattesatser & Gränser</h1>
        <p className="text-muted-foreground">
          Hantera officiella skattesatser och belopp per beskattningsår
        </p>
      </div>

      {/* Year Selection */}
      <Card>
        <CardHeader>
          <CardTitle>Välj beskattningsår</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-4">
            <Label htmlFor="year-select" className="text-sm font-medium">
              Beskattningsår:
            </Label>
            <Select value={selectedYear} onValueChange={setSelectedYear} data-testid="select-tax-year">
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableYears.map(year => (
                  <SelectItem key={year} value={year}>
                    {year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Badge variant="secondary">
              <i className="fas fa-calendar mr-1"></i>
              Aktuellt: {selectedYear}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tax Rates Form */}
        <Card>
          <CardHeader>
            <CardTitle>Skattesatser för {selectedYear}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div>
                <Label htmlFor="state-loan-rate">Statslåneränta (SLR)</Label>
                <div className="mt-1">
                  <Input
                    id="state-loan-rate"
                    type="number"
                    step="0.01"
                    min="0"
                    max="50"
                    {...form.register("stateLoanRate", { valueAsNumber: true })}
                    data-testid="input-state-loan-rate"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Procent per år för beräkning av positiv räntefördelning
                  </p>
                </div>
                {form.formState.errors.stateLoanRate && (
                  <p className="text-sm text-destructive mt-1">
                    {form.formState.errors.stateLoanRate.message}
                  </p>
                )}
              </div>
              
              <div>
                <Label htmlFor="self-employment-tax-rate">Procentsats egenavgifter</Label>
                <div className="mt-1">
                  <Input
                    id="self-employment-tax-rate"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    {...form.register("selfEmploymentTaxRate", { valueAsNumber: true })}
                    data-testid="input-self-employment-tax-rate"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Procentsats för beräkning av schablonavdrag för egenavgifter
                  </p>
                </div>
                {form.formState.errors.selfEmploymentTaxRate && (
                  <p className="text-sm text-destructive mt-1">
                    {form.formState.errors.selfEmploymentTaxRate.message}
                  </p>
                )}
              </div>
              
              <div className="flex items-center justify-between pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const official = getOfficialRates(selectedYear);
                    form.reset(official);
                  }}
                  data-testid="button-load-official"
                >
                  <i className="fas fa-sync-alt mr-2"></i>
                  Ladda officiella värden
                </Button>
                
                <Button
                  type="submit"
                  disabled={updateTaxRatesMutation.isPending}
                  data-testid="button-save-rates"
                >
                  {updateTaxRatesMutation.isPending ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      Sparar...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save mr-2"></i>
                      Spara ändringar
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Current Values & Information */}
        <div className="space-y-6">
          {/* Current Values */}
          <Card>
            <CardHeader>
              <CardTitle>Aktuella värden</CardTitle>
            </CardHeader>
            <CardContent>
              {taxRates ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-muted/50 rounded-md">
                    <div>
                      <div className="font-medium text-foreground">Statslåneränta</div>
                      <div className="text-sm text-muted-foreground">För räntefördelning</div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-foreground" data-testid="text-current-slr">
                        {formatPercent(parseFloat(taxRates.stateLoanRate))}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between p-3 bg-muted/50 rounded-md">
                    <div>
                      <div className="font-medium text-foreground">Egenavgifter</div>
                      <div className="text-sm text-muted-foreground">Schablonavdrag</div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-foreground" data-testid="text-current-self-employment">
                        {formatPercent(parseFloat(taxRates.selfEmploymentTaxRate))}
                      </div>
                    </div>
                  </div>
                  
                  <div className="pt-3 border-t border-border">
                    <div className="flex items-center space-x-2 text-green-600">
                      <i className="fas fa-check-circle"></i>
                      <span className="text-sm">Värden är konfigurerade för {selectedYear}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8">
                  <i className="fas fa-exclamation-triangle text-4xl text-muted-foreground mb-4"></i>
                  <p className="text-muted-foreground">
                    Inga skattesatser konfigurerade för {selectedYear}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Official Rates Reference */}
          <Card>
            <CardHeader>
              <CardTitle>Officiella värden {selectedYear}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="text-sm text-muted-foreground mb-3">
                  Enligt Skatteverkets officiella riktlinjer:
                </div>
                
                {(() => {
                  const official = getOfficialRates(selectedYear);
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Statslåneränta:</span>
                        <span className="font-mono font-medium">{official.stateLoanRate}%</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Egenavgifter:</span>
                        <span className="font-mono font-medium">{official.selfEmploymentTaxRate}%</span>
                      </div>
                    </div>
                  );
                })()}
                
                <div className="pt-3 mt-4 border-t border-border">
                  <div className="text-xs text-muted-foreground">
                    <i className="fas fa-info-circle mr-1"></i>
                    Kontrollera alltid med Skatteverkets senaste information
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Usage Information */}
          <Card>
            <CardHeader>
              <CardTitle>Hur används värdena</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm">
                <div>
                  <h4 className="font-medium text-foreground mb-1">Statslåneränta (SLR)</h4>
                  <p className="text-muted-foreground">
                    Används för att beräkna positiv räntefördelning baserat på 
                    kapitalunderlaget för varje delägare.
                  </p>
                </div>
                
                <div>
                  <h4 className="font-medium text-foreground mb-1">Procentsats egenavgifter</h4>
                  <p className="text-muted-foreground">
                    Används för att beräkna schablonavdrag för egenavgifter 
                    baserat på delägares andel av resultatet.
                  </p>
                </div>
                
                <div className="pt-3 mt-4 border-t border-border">
                  <div className="text-xs text-muted-foreground">
                    Dessa värden påverkar den slutliga skatteberäkningen 
                    för alla delägare i skogsfastigheten.
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" data-testid="button-back">
          <i className="fas fa-arrow-left mr-2"></i>
          Tillbaka till huvudmeny
        </Button>
        
        <div className="flex items-center space-x-3">
          <Button variant="secondary" data-testid="button-export-settings">
            <i className="fas fa-download mr-2"></i>
            Exportera inställningar
          </Button>
        </div>
      </div>
    </div>
  );
}
