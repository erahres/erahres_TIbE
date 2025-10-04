import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import CsvUploadForm from "@/components/co-owners/CsvUploadForm";
import ProgressIndicator from "@/components/layout/ProgressIndicator";
import { formatPercent, parseSwedishNumber } from "@/lib/format";
import { Trash2 } from "lucide-react";

interface Project {
  id: string;
  name: string;
  taxYear: number;
}

interface CoOwner {
  id: string;
  name: string;
  personalNumber: string;
  ownershipYears: Record<string, number>;
}

export default function CoOwnersPage() {
  const { toast } = useToast();
  const [editingCell, setEditingCell] = useState<{ ownerId: string; year: string } | null>(null);
  const [editValue, setEditValue] = useState("");

  const { data: project } = useQuery<Project>({
    queryKey: ['/api/project'],
  });

  const { data: coOwners = [], isLoading } = useQuery<CoOwner[]>({
    queryKey: ['/api/co-owners'],
  });

  // Calculate the last 7 years based on current tax year
  const currentYear = project?.taxYear || new Date().getFullYear();
  const years = Array.from({ length: 7 }, (_, i) => currentYear - i);

  // Calculate total ownership per year
  const totals: Record<string, number> = {};
  years.forEach(year => {
    totals[year.toString()] = coOwners.reduce((sum, owner) => {
      return sum + (owner.ownershipYears[year.toString()] || 0);
    }, 0);
  });

  const allYearsValid = years.every(year => {
    const total = totals[year.toString()];
    return Math.abs(total - 100) < 0.01;
  });

  const updateOwnershipMutation = useMutation({
    mutationFn: async ({ ownerId, ownershipYears }: { ownerId: string; ownershipYears: Record<string, number> }) => {
      const response = await apiRequest("PATCH", `/api/co-owners/${ownerId}`, { ownershipYears });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/co-owners'] });
      toast({
        title: "Uppdaterad",
        description: "Ägarandelen har uppdaterats",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Fel",
        description: error.message || "Kunde inte uppdatera ägarandel",
        variant: "destructive",
      });
    },
  });

  const deleteCoOwnerMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/co-owners/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/co-owners'] });
      toast({
        title: "Borttagen",
        description: "Delägaren har tagits bort",
      });
    },
    onError: () => {
      toast({
        title: "Fel",
        description: "Kunde inte ta bort delägare",
        variant: "destructive",
      });
    },
  });

  const handleCellClick = (ownerId: string, year: string, currentValue: number | undefined) => {
    setEditingCell({ ownerId, year });
    // Format for editing with Swedish decimal separator
    setEditValue(currentValue?.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || "");
  };

  const handleCellBlur = (owner: CoOwner) => {
    if (editingCell) {
      // Parse Swedish number format (comma as decimal separator)
      const newValue = parseSwedishNumber(editValue);
      if (newValue !== null && newValue >= 0 && newValue <= 100) {
        const updatedYears = { ...owner.ownershipYears, [editingCell.year]: newValue };
        updateOwnershipMutation.mutate({ ownerId: owner.id, ownershipYears: updatedYears });
      }
      setEditingCell(null);
    }
  };

  const handleDelete = (id: string) => {
    if (window.confirm("Är du säker på att du vill ta bort denna delägare?")) {
      deleteCoOwnerMutation.mutate(id);
    }
  };

  const progressSteps = [
    { number: 1, label: "Delägare", isActive: true },
    { number: 2, label: "Import", isCompleted: allYearsValid },
    { number: 3, label: "Justering" },
    { number: 4, label: "Export" },
  ];

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Delägarhantering</h1>
          <p className="text-muted-foreground">Laddar delägare...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Delägarhantering</h1>
        <p className="text-muted-foreground">
          Hantera delägare och deras ägarandelar per år (7-års översikt)
        </p>
      </div>

      <ProgressIndicator steps={progressSteps} />

      <div className="grid grid-cols-1 gap-6">
        <CsvUploadForm />
        
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <i className="fas fa-table text-primary"></i>
              <span>Ägarandelar per år</span>
            </CardTitle>
            <CardDescription>
              Visar de senaste 7 åren ({years[years.length - 1]} - {years[0]}). Klicka för att redigera.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[200px]">Namn</TableHead>
                    <TableHead className="min-w-[150px]">Personnummer</TableHead>
                    {years.map(year => (
                      <TableHead key={year} className="text-center min-w-[100px]">
                        {year}
                      </TableHead>
                    ))}
                    <TableHead className="text-center">Åtgärder</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {coOwners.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={years.length + 3} className="text-center py-8 text-muted-foreground">
                        Inga delägare har lagts till ännu. Ladda upp en CSV-fil för att komma igång.
                      </TableCell>
                    </TableRow>
                  ) : (
                    coOwners.map((owner) => (
                      <TableRow key={owner.id} data-testid={`row-co-owner-${owner.id}`}>
                        <TableCell className="font-medium">{owner.name}</TableCell>
                        <TableCell className="font-mono text-sm text-muted-foreground">
                          {owner.personalNumber}
                        </TableCell>
                        {years.map(year => {
                          const yearStr = year.toString();
                          const value = owner.ownershipYears[yearStr];
                          const isEditing = editingCell?.ownerId === owner.id && editingCell?.year === yearStr;
                          
                          return (
                            <TableCell key={year} className="text-center">
                              {isEditing ? (
                                <Input
                                  type="text"
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  onBlur={() => handleCellBlur(owner)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleCellBlur(owner);
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="w-24 text-center"
                                  autoFocus
                                  placeholder="0,00"
                                  data-testid={`input-ownership-${owner.id}-${year}`}
                                />
                              ) : (
                                <div
                                  onClick={() => handleCellClick(owner.id, yearStr, value)}
                                  className="cursor-pointer hover:bg-muted p-2 rounded"
                                  data-testid={`cell-ownership-${owner.id}-${year}`}
                                >
                                  {value !== undefined ? (
                                    <Badge variant="secondary">{formatPercent(value)}</Badge>
                                  ) : (
                                    <span className="text-muted-foreground">-</span>
                                  )}
                                </div>
                              )}
                            </TableCell>
                          );
                        })}
                        <TableCell className="text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(owner.id)}
                            className="text-destructive hover:text-destructive/80"
                            data-testid={`button-delete-${owner.id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
                {coOwners.length > 0 && (
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={2} className="font-medium">
                        Total per år
                      </TableCell>
                      {years.map(year => {
                        const total = totals[year.toString()] || 0;
                        const isValid = Math.abs(total - 100) < 0.01;
                        
                        return (
                          <TableCell key={year} className="text-center">
                            <Badge 
                              variant={isValid ? "default" : "destructive"}
                              data-testid={`badge-total-${year}`}
                            >
                              {formatPercent(total)}
                            </Badge>
                          </TableCell>
                        );
                      })}
                      <TableCell></TableCell>
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <Button variant="ghost" data-testid="button-back">
          <i className="fas fa-arrow-left mr-2"></i>
          Tillbaka
        </Button>
        
        <Link href="/sie-import">
          <Button 
            disabled={!allYearsValid}
            data-testid="button-next"
          >
            Nästa: Import SIE-fil
            <i className="fas fa-arrow-right ml-2"></i>
          </Button>
        </Link>
      </div>
    </div>
  );
}
