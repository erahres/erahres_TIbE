import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import ProgressIndicator from "@/components/layout/ProgressIndicator";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { formatNumber, parseSwedishNumber } from "@/lib/format";

const adjustmentRowSchema = z.object({
  accountNumber: z.string(),
  description: z.string().optional().default(""),
  debit: z.string().optional().default("0"),
  credit: z.string().optional().default("0"),
}).refine(data => {
  const debit = parseFloat(data.debit || "0");
  const credit = parseFloat(data.credit || "0");
  return debit >= 0 && credit >= 0;
}, {
  message: "Debet och kredit måste vara ≥ 0"
}).refine(data => {
  const debit = parseFloat((data.debit || "0").replace(",", "."));
  const credit = parseFloat((data.credit || "0").replace(",", "."));
  // Only validate if description is provided
  if (data.description && data.description.trim()) {
    // XOR validation: exactly one of debit OR credit must be > 0, not both
    return (debit > 0 && credit === 0) || (credit > 0 && debit === 0);
  }
  return true;
}, {
  message: "Antingen debet ELLER kredit måste vara > 0 (inte båda)"
});

const batchAdjustmentSchema = z.object({
  adjustments: z.array(adjustmentRowSchema)
}).refine(data => {
  const filledRows = data.adjustments.filter(row => 
    row.description && row.description.trim() && 
    (parseFloat((row.debit || "0").replace(",", ".")) > 0 || parseFloat((row.credit || "0").replace(",", ".")) > 0)
  );
  
  if (filledRows.length === 0) return true; // No adjustments is valid
  
  const totalDebit = filledRows.reduce((sum, row) => sum + parseFloat((row.debit || "0").replace(",", ".")), 0);
  const totalCredit = filledRows.reduce((sum, row) => sum + parseFloat((row.credit || "0").replace(",", ".")), 0);
  return Math.abs(totalDebit - totalCredit) < 0.01;
}, {
  message: "Totalt debet måste vara lika med totalt kredit",
  path: ["adjustments"]
});

type BatchAdjustmentFormData = z.infer<typeof batchAdjustmentSchema>;

interface AccountOverview {
  accountNumber: string;
  name: string;
  openingBalance: number;
  adjustmentDebit: number;
  adjustmentCredit: number;
  adjustmentNet: number;
  existingAdjustments: number;
  finalBalance: number;
}

export default function AdjustmentsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");

  const { data: accountsOverview = [], isLoading } = useQuery<AccountOverview[]>({
    queryKey: ['/api/accounts-overview'],
  });

  // Filter accounts based on search term
  const filteredAccounts = useMemo(() => {
    if (!searchTerm.trim()) return accountsOverview;
    const term = searchTerm.toLowerCase();
    return accountsOverview.filter(account => 
      account.accountNumber.toLowerCase().includes(term) ||
      account.name.toLowerCase().includes(term)
    );
  }, [accountsOverview, searchTerm]);

  // Initialize form with one row per account
  const form = useForm<BatchAdjustmentFormData>({
    resolver: zodResolver(batchAdjustmentSchema),
    defaultValues: {
      adjustments: filteredAccounts.map(account => ({
        accountNumber: account.accountNumber,
        description: "",
        debit: "0",
        credit: "0",
      }))
    },
  });

  const { fields, replace } = useFieldArray({
    control: form.control,
    name: "adjustments"
  });

  // Update fields when filtered accounts change (using useEffect, not useMemo)
  useEffect(() => {
    if (filteredAccounts.length > 0) {
      form.reset({
        adjustments: filteredAccounts.map(account => ({
          accountNumber: account.accountNumber,
          description: "",
          debit: "0",
          credit: "0",
        }))
      });
    }
  }, [filteredAccounts, form]);

  const saveBatchAdjustmentMutation = useMutation({
    mutationFn: async (data: BatchAdjustmentFormData) => {
      // Filter out empty rows (no description or amounts)
      const validItems = data.adjustments.filter(adj => 
        adj.description && adj.description.trim() && 
        (normalizeAmount(adj.debit || "0") > 0 || normalizeAmount(adj.credit || "0") > 0)
      ).map(adj => ({
        ...adj,
        debit: formatNumber(normalizeAmount(adj.debit || "0")),
        credit: formatNumber(normalizeAmount(adj.credit || "0"))
      }));

      if (validItems.length === 0) {
        throw new Error("Inga justeringar att spara");
      }

      const response = await apiRequest("POST", "/api/adjustments/batch", {
        items: validItems
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/accounts-overview'] });
      queryClient.invalidateQueries({ queryKey: ['/api/adjustments'] });
      
      // Reset form
      replace(filteredAccounts.map(account => ({
        accountNumber: account.accountNumber,
        description: "",
        debit: "0",
        credit: "0",
      })));
      
      toast({
        title: "Justeringar sparade",
        description: "Bokslutsverifikatet har sparats",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Fel",
        description: error?.message || "Kunde inte spara justeringar",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: BatchAdjustmentFormData) => {
    saveBatchAdjustmentMutation.mutate(data);
  };

  const clearRow = (index: number) => {
    form.setValue(`adjustments.${index}.description`, "");
    form.setValue(`adjustments.${index}.debit`, "0");
    form.setValue(`adjustments.${index}.credit`, "0");
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('sv-SE', {
      style: 'currency',
      currency: 'SEK',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  // Watch form values for live calculations
  const watchedAdjustments = form.watch("adjustments");
  
  // Helper function to normalize Swedish decimal commas
  const normalizeAmount = (value: string): number => {
    return parseFloat(value.replace(",", ".") || "0");
  };

  const { totalDebit, totalCredit, pendingCount } = useMemo(() => {
    const debit = watchedAdjustments.reduce((sum, adj) => {
      if (adj.description && adj.description.trim()) {
        return sum + normalizeAmount(adj.debit || "0");
      }
      return sum;
    }, 0);
    
    const credit = watchedAdjustments.reduce((sum, adj) => {
      if (adj.description && adj.description.trim()) {
        return sum + normalizeAmount(adj.credit || "0");
      }
      return sum;
    }, 0);
    
    const count = watchedAdjustments.filter(adj => 
      adj.description && adj.description.trim() && 
      (normalizeAmount(adj.debit || "0") > 0 || normalizeAmount(adj.credit || "0") > 0)
    ).length;
    
    return { totalDebit: debit, totalCredit: credit, pendingCount: count };
  }, [watchedAdjustments]);
  
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;
  const canSave = pendingCount > 0 && isBalanced;

  const progressSteps = [
    { number: 1, label: "Delägare", isCompleted: true },
    { number: 2, label: "Import", isCompleted: true },
    { number: 3, label: "Justering", isActive: true },
    { number: 4, label: "Export" },
  ];

  if (isLoading) {
    return <div className="flex items-center justify-center h-64">Laddar konton...</div>;
  }

  return (
    <div className="space-y-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Bokslutsverifikat</h1>
        <p className="text-muted-foreground">
          Lägg till justeringar rad för rad i tabellen nedan
        </p>
      </div>

      <ProgressIndicator steps={progressSteps} />

      {/* Search and Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Sök konton</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Sök efter kontonummer eller kontonamn..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
                data-testid="input-search-accounts"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Verifikatbalans</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Debet:</span>
                <span className="font-mono text-sm" data-testid="text-total-debit">
                  {formatCurrency(totalDebit)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Kredit:</span>
                <span className="font-mono text-sm" data-testid="text-total-credit">
                  {formatCurrency(totalCredit)}
                </span>
              </div>
              <div className="pt-2 border-t">
                {isBalanced ? (
                  <div className="flex items-center text-green-600 text-sm">
                    <i className="fas fa-check-circle mr-2"></i>
                    <span data-testid="text-balanced">Balanserat</span>
                  </div>
                ) : (
                  <div className="flex items-center text-amber-600 text-sm">
                    <i className="fas fa-exclamation-triangle mr-2"></i>
                    <span data-testid="text-unbalanced">
                      Diff: {formatCurrency(Math.abs(totalDebit - totalCredit))}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Konton:</span>
                <span className="text-sm" data-testid="text-accounts-count">
                  {filteredAccounts.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Justeringar:</span>
                <span className="text-sm" data-testid="text-pending-count">
                  {pendingCount}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Accounts Table */}
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle>Kontoöversikt och justeringar</CardTitle>
              <Button
                type="submit"
                disabled={!canSave || saveBatchAdjustmentMutation.isPending}
                data-testid="button-save-adjustments"
              >
                {saveBatchAdjustmentMutation.isPending ? (
                  "Sparar..."
                ) : (
                  <>
                    <i className="fas fa-save mr-2"></i>
                    Spara alla justeringar
                  </>
                )}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="max-h-[600px] overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background">
                  <TableRow>
                    <TableHead className="w-20">Konto</TableHead>
                    <TableHead className="min-w-48">Kontonamn</TableHead>
                    <TableHead className="w-24 text-right">Ingående</TableHead>
                    <TableHead className="w-16 text-center">Befintlig</TableHead>
                    <TableHead className="min-w-48">Beskrivning</TableHead>
                    <TableHead className="w-24 text-right">Debet</TableHead>
                    <TableHead className="w-24 text-right">Kredit</TableHead>
                    <TableHead className="w-24 text-right">Slutbalans</TableHead>
                    <TableHead className="w-16 text-center">Åtgärd</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fields.map((field, index) => {
                    const account = filteredAccounts[index];
                    if (!account) return null;
                    
                    const currentDebit = normalizeAmount(form.watch(`adjustments.${index}.debit`) || "0");
                    const currentCredit = normalizeAmount(form.watch(`adjustments.${index}.credit`) || "0");
                    const projectedBalance = account.finalBalance + currentDebit - currentCredit;
                    
                    return (
                      <TableRow key={field.id} data-testid={`row-account-${account.accountNumber}`}>
                        <TableCell className="font-mono text-sm">
                          {account.accountNumber}
                        </TableCell>
                        <TableCell className="text-sm">
                          {account.name}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {formatCurrency(account.openingBalance)}
                        </TableCell>
                        <TableCell className="text-center">
                          {account.existingAdjustments > 0 && (
                            <Badge variant="secondary" className="text-xs">
                              {account.existingAdjustments}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Input
                            {...form.register(`adjustments.${index}.description`)}
                            placeholder="Beskrivning..."
                            className="h-8 text-sm"
                            data-testid={`input-description-${account.accountNumber}`}
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            {...form.register(`adjustments.${index}.debit`)}
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-8 text-sm text-right"
                            data-testid={`input-debit-${account.accountNumber}`}
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            {...form.register(`adjustments.${index}.credit`)}
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-8 text-sm text-right"
                            data-testid={`input-credit-${account.accountNumber}`}
                          />
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {formatCurrency(projectedBalance)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => clearRow(index)}
                            className="h-6 w-6 p-0"
                            data-testid={`button-clear-${account.accountNumber}`}
                          >
                            <i className="fas fa-times text-xs"></i>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
                {pendingCount > 0 && (
                  <TableRow className="font-medium bg-muted/50">
                    <TableCell colSpan={5}>Summa justeringar</TableCell>
                    <TableCell className="text-right font-mono">
                      {formatCurrency(totalDebit)}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatCurrency(totalCredit)}
                    </TableCell>
                    <TableCell colSpan={2}>
                      {isBalanced ? (
                        <Badge variant="default" className="mx-auto">
                          <i className="fas fa-check mr-1"></i>
                          Balanserat
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="mx-auto">
                          <i className="fas fa-exclamation-triangle mr-1"></i>
                          Obalans
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                )}
              </Table>
            </div>
            
            {form.formState.errors.adjustments && (
              <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                <p className="text-sm text-destructive">
                  {form.formState.errors.adjustments.message}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </form>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Link href="/sie-import">
          <Button variant="ghost" data-testid="button-back">
            <i className="fas fa-arrow-left mr-2"></i>
            Tillbaka
          </Button>
        </Link>
        
        <div className="flex items-center space-x-3">
          <Link href="/processing">
            <Button data-testid="button-next">
              Nästa: Bearbetning
              <i className="fas fa-arrow-right ml-2"></i>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
