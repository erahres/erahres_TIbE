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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const mappingSchema = z.object({
  accountNumber: z.string().min(1, "Kontonummer krävs"),
  sruCode: z.string().min(1, "SRU-kod krävs"),
  description: z.string().min(1, "Beskrivning krävs"),
});

type MappingFormData = z.infer<typeof mappingSchema>;

interface SruMapping {
  id: string;
  accountNumber: string;
  sruCode: string;
  description: string;
  isActive: boolean;
}

export default function SruMappingPage() {
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingMapping, setEditingMapping] = useState<SruMapping | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: mappings = [], isLoading } = useQuery<SruMapping[]>({
    queryKey: ['/api/sru-mappings'],
  });

  const form = useForm<MappingFormData>({
    resolver: zodResolver(mappingSchema),
    defaultValues: {
      accountNumber: "",
      sruCode: "",
      description: "",
    },
  });

  const updateMappingMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<SruMapping> }) => {
      const response = await apiRequest("PATCH", `/api/sru-mappings/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/sru-mappings'] });
      setIsEditDialogOpen(false);
      setEditingMapping(null);
      form.reset();
      toast({
        title: "Mappning uppdaterad",
        description: "SRU-mappningen har uppdaterats",
      });
    },
    onError: () => {
      toast({
        title: "Fel",
        description: "Kunde inte uppdatera mappningen",
        variant: "destructive",
      });
    },
  });

  const handleEditMapping = (mapping: SruMapping) => {
    setEditingMapping(mapping);
    form.reset({
      accountNumber: mapping.accountNumber,
      sruCode: mapping.sruCode,
      description: mapping.description,
    });
    setIsEditDialogOpen(true);
  };

  const onSubmit = (data: MappingFormData) => {
    if (editingMapping) {
      updateMappingMutation.mutate({
        id: editingMapping.id,
        data: data,
      });
    }
  };

  const handleDeactivateMapping = (id: string) => {
    if (window.confirm("Är du säker på att du vill inaktivera denna mappning?")) {
      updateMappingMutation.mutate({
        id,
        data: { isActive: false },
      });
    }
  };

  const handleActivateMapping = (id: string) => {
    updateMappingMutation.mutate({
      id,
      data: { isActive: true },
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">SRU-mappning</h1>
          <p className="text-muted-foreground">Laddar mappningar...</p>
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">SRU-mappning</h1>
        <p className="text-muted-foreground">
          Konfigurera mappning mellan bokföringskonton och SRU-koder för Skatteverket
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Aktiva mappningar</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground" data-testid="text-active-mappings">
              {mappings.filter(m => m.isActive).length}
            </div>
            <div className="text-xs text-muted-foreground">Används vid export</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Totalt mappningar</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground" data-testid="text-total-mappings">
              {mappings.length}
            </div>
            <div className="text-xs text-muted-foreground">I systemet</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Standardmappningar</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {mappings.filter(m => ['3000', '4010', '5010', '6110', '7210'].includes(m.accountNumber)).length}
            </div>
            <div className="text-xs text-muted-foreground">Fördefinierade</div>
          </CardContent>
        </Card>
      </div>

      {/* Mappings Table */}
      <Card>
        <CardHeader>
          <CardTitle>Konto till SRU-mappning</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kontonummer</TableHead>
                <TableHead>SRU-kod</TableHead>
                <TableHead>Beskrivning</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-center">Åtgärder</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mappings.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    Inga mappningar konfigurerade
                  </TableCell>
                </TableRow>
              ) : (
                mappings.map((mapping) => (
                  <TableRow key={mapping.id} data-testid={`row-mapping-${mapping.id}`}>
                    <TableCell className="font-mono font-medium">{mapping.accountNumber}</TableCell>
                    <TableCell className="font-mono">{mapping.sruCode}</TableCell>
                    <TableCell>{mapping.description}</TableCell>
                    <TableCell>
                      <Badge 
                        variant={mapping.isActive ? "default" : "secondary"}
                        data-testid={`badge-status-${mapping.id}`}
                      >
                        {mapping.isActive ? "Aktiv" : "Inaktiv"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center space-x-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEditMapping(mapping)}
                          data-testid={`button-edit-${mapping.id}`}
                        >
                          <i className="fas fa-edit text-sm"></i>
                        </Button>
                        
                        {mapping.isActive ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeactivateMapping(mapping.id)}
                            className="text-amber-600 hover:text-amber-700"
                            data-testid={`button-deactivate-${mapping.id}`}
                          >
                            <i className="fas fa-pause text-sm"></i>
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleActivateMapping(mapping.id)}
                            className="text-green-600 hover:text-green-700"
                            data-testid={`button-activate-${mapping.id}`}
                          >
                            <i className="fas fa-play text-sm"></i>
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Information Card */}
      <Card>
        <CardHeader>
          <CardTitle>Om SRU-mappningar</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <p className="text-muted-foreground">
              SRU-mappningar bestämmer hur bokföringskonton mappas till Skatteverkets standardiserade 
              rutinuppgifter (SRU-koder) i NE-bilagan.
            </p>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h4 className="font-medium text-foreground mb-2">Vanliga mappningar:</h4>
                <div className="space-y-1 text-sm text-muted-foreground">
                  <div>3000 → 701 (Försäljning trävaror)</div>
                  <div>4010 → 702 (Material och varor)</div>
                  <div>5010 → 703 (Lokalkostnader)</div>
                  <div>6110 → 704 (Kontorsmaterial)</div>
                  <div>7210 → 705 (Avskrivningar)</div>
                </div>
              </div>
              
              <div>
                <h4 className="font-medium text-foreground mb-2">Tips:</h4>
                <div className="space-y-1 text-sm text-muted-foreground">
                  <div>• Kontrollera mappningarna innan export</div>
                  <div>• Inaktiva mappningar används inte i SRU-filen</div>
                  <div>• Konsultera Skatteverkets dokumentation</div>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Edit Mapping Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Redigera mappning</DialogTitle>
          </DialogHeader>
          
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="edit-account-number">Kontonummer</Label>
              <Input
                id="edit-account-number"
                {...form.register("accountNumber")}
                data-testid="input-edit-account-number"
              />
              {form.formState.errors.accountNumber && (
                <p className="text-sm text-destructive mt-1">
                  {form.formState.errors.accountNumber.message}
                </p>
              )}
            </div>
            
            <div>
              <Label htmlFor="edit-sru-code">SRU-kod</Label>
              <Input
                id="edit-sru-code"
                {...form.register("sruCode")}
                data-testid="input-edit-sru-code"
              />
              {form.formState.errors.sruCode && (
                <p className="text-sm text-destructive mt-1">
                  {form.formState.errors.sruCode.message}
                </p>
              )}
            </div>
            
            <div>
              <Label htmlFor="edit-description">Beskrivning</Label>
              <Input
                id="edit-description"
                {...form.register("description")}
                data-testid="input-edit-description"
              />
              {form.formState.errors.description && (
                <p className="text-sm text-destructive mt-1">
                  {form.formState.errors.description.message}
                </p>
              )}
            </div>
            
            <div className="flex items-center justify-end space-x-3 pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsEditDialogOpen(false)}
                data-testid="button-cancel-edit"
              >
                Avbryt
              </Button>
              <Button
                type="submit"
                disabled={updateMappingMutation.isPending}
                data-testid="button-save-mapping"
              >
                {updateMappingMutation.isPending ? "Sparar..." : "Spara ändringar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" data-testid="button-back">
          <i className="fas fa-arrow-left mr-2"></i>
          Tillbaka till huvudmeny
        </Button>
      </div>
    </div>
  );
}
