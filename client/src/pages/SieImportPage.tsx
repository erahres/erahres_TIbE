import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ProgressIndicator from "@/components/layout/ProgressIndicator";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

interface Account {
  number: string;
  name: string;
  balance: number;
}

interface SieFile {
  id: string;
  filename: string;
  accounts: Account[];
  uploadedAt: string;
}

export default function SieImportPage() {
  const [uploadedAccounts, setUploadedAccounts] = useState<Account[]>([]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: existingSieFile } = useQuery<SieFile>({
    queryKey: ['/api/sie-file'],
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('sieFile', file);
      
      const response = await fetch('/api/sie-upload', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Upload failed');
      }
      
      return response.json();
    },
    onSuccess: (data) => {
      setUploadedAccounts(data.accounts);
      queryClient.invalidateQueries({ queryKey: ['/api/sie-file'] });
      toast({
        title: "SIE-fil importerad",
        description: `Filen innehåller ${data.accounts.length} konton`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Import misslyckades",
        description: error.message || "Kunde inte importera SIE-filen",
        variant: "destructive",
      });
    },
  });

  const reparseMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/sie-reparse');
      return await response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/sie-file'] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts-overview'] });
      toast({
        title: "SIE-fil re-parsad",
        description: `Filen innehåller nu ${data.accountCount} konton`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Re-parsning misslyckades",
        description: error.message || "Kunde inte re-parsa SIE-filen",
        variant: "destructive",
      });
    },
  });

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      uploadMutation.mutate(file);
    }
  }, [uploadMutation]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/plain': ['.se']
    },
    maxFiles: 1
  });

  const progressSteps = [
    { number: 1, label: "Delägare", isCompleted: true },
    { number: 2, label: "Import", isActive: true },
    { number: 3, label: "Justering" },
    { number: 4, label: "Export" },
  ];

  const accounts = uploadedAccounts.length > 0 ? uploadedAccounts : (existingSieFile?.accounts || []);
  const hasFile = existingSieFile || uploadedAccounts.length > 0;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('sv-SE', {
      style: 'currency',
      currency: 'SEK',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <div className="space-y-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Import SIE4-fil</h1>
        <p className="text-muted-foreground">
          Ladda upp din bokföringsfil för att importera kontosaldon
        </p>
      </div>

      <ProgressIndicator steps={progressSteps} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* File Upload */}
        <Card>
          <CardHeader>
            <CardTitle>Ladda upp SIE4-fil</CardTitle>
          </CardHeader>
          <CardContent>
            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
                isDragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
              }`}
              data-testid="dropzone-sie-upload"
            >
              <input {...getInputProps()} />
              <i className="fas fa-file-upload text-4xl text-muted-foreground mb-4"></i>
              <h3 className="text-lg font-medium text-foreground mb-2">
                {isDragActive ? 'Släpp filen här' : 'Ladda upp SIE4-fil'}
              </h3>
              <p className="text-muted-foreground mb-4">
                Dra och släpp filen här eller klicka för att välja
              </p>
              <Button type="button" disabled={uploadMutation.isPending} data-testid="button-choose-file">
                {uploadMutation.isPending ? 'Laddar upp...' : 'Välj fil'}
              </Button>
            </div>
            
            {existingSieFile && (
              <div className="mt-4 p-3 bg-muted rounded-md">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="text-sm font-medium">{existingSieFile.filename}</div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(existingSieFile.uploadedAt).toLocaleDateString('sv-SE')} • {existingSieFile.accounts.length} konton
                    </div>
                  </div>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => reparseMutation.mutate()}
                    disabled={reparseMutation.isPending}
                    data-testid="button-reparse-sie"
                  >
                    {reparseMutation.isPending ? 'Re-parsar...' : 'Re-parsa'}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Import Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Importerad data</CardTitle>
          </CardHeader>
          <CardContent>
            {accounts.length > 0 ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-center">
                  <div>
                    <div className="text-2xl font-bold text-foreground" data-testid="text-accounts-count">
                      {accounts.length}
                    </div>
                    <div className="text-xs text-muted-foreground">Konton</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-foreground" data-testid="text-total-balance">
                      {formatCurrency(accounts.reduce((sum, acc) => sum + Math.abs(acc.balance), 0))}
                    </div>
                    <div className="text-xs text-muted-foreground">Total omsättning</div>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <div className="text-sm font-medium">Kontotyper:</div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>Tillgångar: {accounts.filter(a => a.number.startsWith('1')).length}</div>
                    <div>Skulder: {accounts.filter(a => a.number.startsWith('2')).length}</div>
                    <div>Intäkter: {accounts.filter(a => a.number.startsWith('3')).length}</div>
                    <div>Kostnader: {accounts.filter(a => a.number.startsWith('4') || a.number.startsWith('5') || a.number.startsWith('6') || a.number.startsWith('7')).length}</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8">
                <i className="fas fa-file-excel text-4xl text-muted-foreground mb-4"></i>
                <p className="text-muted-foreground">Ingen fil har importerats än</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Account Preview */}
      {accounts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Kontosaldon (förhandsvisning)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="max-h-96 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Konto</TableHead>
                    <TableHead>Beskrivning</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.slice(0, 20).map((account) => (
                    <TableRow key={account.number} data-testid={`row-account-${account.number}`}>
                      <TableCell className="font-mono">{account.number}</TableCell>
                      <TableCell>{account.name}</TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(account.balance)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {accounts.length > 20 && (
                <div className="p-4 text-center text-muted-foreground text-sm">
                  ... och {accounts.length - 20} konton till
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Link href="/co-owners">
          <Button variant="ghost" data-testid="button-back">
            <i className="fas fa-arrow-left mr-2"></i>
            Tillbaka
          </Button>
        </Link>
        
        <div className="flex items-center space-x-3">
          <Link href="/adjustments">
            <Button
              disabled={!hasFile}
              data-testid="button-next"
            >
              Nästa: Bokslutsverifikat
              <i className="fas fa-arrow-right ml-2"></i>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
