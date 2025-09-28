import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import ProgressIndicator from "@/components/layout/ProgressIndicator";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

const adjustmentSchema = z.object({
  accountNumber: z.string().min(1, "Kontonummer krävs"),
  description: z.string().min(1, "Beskrivning krävs"),
  debit: z.number().min(0),
  credit: z.number().min(0),
}).refine(data => data.debit > 0 || data.credit > 0, {
  message: "Antingen debet eller kredit måste vara större än 0"
});

type AdjustmentFormData = z.infer<typeof adjustmentSchema>;

interface AdjustmentEntry {
  id: string;
  accountNumber: string;
  description: string;
  debit: string;
  credit: string;
}

export default function AdjustmentsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: adjustments = [], isLoading } = useQuery<AdjustmentEntry[]>({
    queryKey: ['/api/adjustments'],
  });

  const form = useForm<AdjustmentFormData>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: {
      accountNumber: "",
      description: "",
      debit: 0,
      credit: 0,
    },
  });

  const createAdjustmentMutation = useMutation({
    mutationFn: async (data: AdjustmentFormData) => {
      const response = await apiRequest("POST", "/api/adjustments", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/adjustments'] });
      form.reset();
      toast({
        title: "Justering tillagd",
        description: "Justeringsposten har lagts till",
      });
    },
    onError: () => {
      toast({
        title: "Fel",
        description: "Kunde inte lägga till justering",
        variant: "destructive",
      });
    },
  });

  const deleteAdjustmentMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/adjustments/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/adjustments'] });
      toast({
        title: "Justering borttagen",
        description: "Justeringsposten har tagits bort",
      });
    },
    onError: () => {
      toast({
        title: "Fel",
        description: "Kunde inte ta bort justering",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: AdjustmentFormData) => {
    createAdjustmentMutation.mutate(data);
  };

  const handleDelete = (id: string) => {
    if (window.confirm("Är du säker på att du vill ta bort denna justering?")) {
      deleteAdjustmentMutation.mutate(id);
    }
  };

  const formatCurrency = (amount: string) => {
    return new Intl.NumberFormat('sv-SE', {
      style: 'currency',
      currency: 'SEK',
      minimumFractionDigits: 2,
    }).format(parseFloat(amount));
  };

  const totalDebit = adjustments.reduce((sum, adj) => sum + parseFloat(adj.debit || '0'), 0);
  const totalCredit = adjustments.reduce((sum, adj) => sum + parseFloat(adj.credit || '0'), 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;

  const progressSteps = [
    { number: 1, label: "Delägare", isCompleted: true },
    { number: 2, label: "Import", isCompleted: true },
    { number: 3, label: "Justering", isActive: true },
    { number: 4, label: "Export" },
  ];

  return (
    <div className="space-y-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Bokslutsverifikat</h1>
        <p className="text-muted-foreground">
          Lägg till justeringar som ska appliceras på kontosaldona
        </p>
      </div>

      <ProgressIndicator steps={progressSteps} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Add Adjustment Form */}
        <Card>
          <CardHeader>
            <CardTitle>Lägg till justering</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <Label htmlFor="accountNumber">Kontonummer</Label>
                <Input
                  id="accountNumber"
                  placeholder="1510"
                  {...form.register("accountNumber")}
                  data-testid="input-account-number"
                />
                {form.formState.errors.accountNumber && (
                  <p className="text-sm text-destructive mt-1">
                    {form.formState.errors.accountNumber.message}
                  </p>
                )}
              </div>
              
              <div>
                <Label htmlFor="description">Beskrivning</Label>
                <Input
                  id="description"
                  placeholder="Bokslutsverifikat"
                  {...form.register("description")}
                  data-testid="input-description"
                />
                {form.formState.errors.description && (
                  <p className="text-sm text-destructive mt-1">
                    {form.formState.errors.description.message}
                  </p>
                )}
              </div>
              
              <div>
                <Label htmlFor="debit">Debet</Label>
                <Input
                  id="debit"
                  type="number"
                  min="0"
                  step="0.01"
                  {...form.register("debit", { valueAsNumber: true })}
                  data-testid="input-debit"
                />
              </div>
              
              <div>
                <Label htmlFor="credit">Kredit</Label>
                <Input
                  id="credit"
                  type="number"
                  min="0"
                  step="0.01"
                  {...form.register("credit", { valueAsNumber: true })}
                  data-testid="input-credit"
                />
              </div>
              
              <Button
                type="submit"
                className="w-full"
                disabled={createAdjustmentMutation.isPending}
                data-testid="button-add-adjustment"
              >
                {createAdjustmentMutation.isPending ? (
                  "Lägger till..."
                ) : (
                  <>
                    <i className="fas fa-plus mr-2"></i>
                    Lägg till
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Balance Check */}
        <Card>
          <CardHeader>
            <CardTitle>Verifikatbalans</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-sm text-muted-foreground">Total Debet</div>
                  <div className="text-lg font-mono" data-testid="text-total-debit">
                    {formatCurrency(totalDebit.toString())}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Total Kredit</div>
                  <div className="text-lg font-mono" data-testid="text-total-credit">
                    {formatCurrency(totalCredit.toString())}
                  </div>
                </div>
              </div>
              
              <div className="pt-4 border-t">
                <div className="flex items-center space-x-2">
                  {isBalanced ? (
                    <>
                      <i className="fas fa-check-circle text-green-600"></i>
                      <span className="text-sm font-medium text-green-600" data-testid="text-balanced">
                        Verifikatet balanserar
                      </span>
                    </>
                  ) : (
                    <>
                      <i className="fas fa-exclamation-triangle text-amber-600"></i>
                      <span className="text-sm font-medium text-amber-600" data-testid="text-unbalanced">
                        Differens: {formatCurrency(Math.abs(totalDebit - totalCredit).toString())}
                      </span>
                    </>
                  )}
                </div>
                {!isBalanced && (
                  <div className="text-xs text-muted-foreground mt-1">
                    Debet och kredit måste vara lika stora
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Sammanfattning</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 text-center">
                <div>
                  <div className="text-2xl font-bold text-foreground" data-testid="text-adjustments-count">
                    {adjustments.length}
                  </div>
                  <div className="text-xs text-muted-foreground">Justeringar</div>
                </div>
              </div>
              
              <div className="text-xs text-muted-foreground">
                <i className="fas fa-info-circle mr-1"></i>
                Justeringarna kommer att appliceras på kontosaldona vid bearbetning
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Adjustments Table */}
      <Card>
        <CardHeader>
          <CardTitle>Bokslutsverifikat</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Konto</TableHead>
                <TableHead>Beskrivning</TableHead>
                <TableHead className="text-right">Debet</TableHead>
                <TableHead className="text-right">Kredit</TableHead>
                <TableHead className="text-center">Åtgärder</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {adjustments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    Inga justeringar har lagts till ännu
                  </TableCell>
                </TableRow>
              ) : (
                adjustments.map((adjustment) => (
                  <TableRow key={adjustment.id} data-testid={`row-adjustment-${adjustment.id}`}>
                    <TableCell className="font-mono">{adjustment.accountNumber}</TableCell>
                    <TableCell>{adjustment.description}</TableCell>
                    <TableCell className="text-right font-mono">
                      {parseFloat(adjustment.debit) > 0 ? formatCurrency(adjustment.debit) : '-'}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {parseFloat(adjustment.credit) > 0 ? formatCurrency(adjustment.credit) : '-'}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(adjustment.id)}
                          className="text-destructive hover:text-destructive/80"
                          data-testid={`button-delete-${adjustment.id}`}
                        >
                          <i className="fas fa-trash text-sm"></i>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
            {adjustments.length > 0 && (
              <TableRow className="font-medium bg-muted/50">
                <TableCell colSpan={2}>Summa</TableCell>
                <TableCell className="text-right font-mono">
                  {formatCurrency(totalDebit.toString())}
                </TableCell>
                <TableCell className="text-right font-mono">
                  {formatCurrency(totalCredit.toString())}
                </TableCell>
                <TableCell>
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
        </CardContent>
      </Card>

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
