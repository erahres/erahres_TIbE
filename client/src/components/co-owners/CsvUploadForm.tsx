import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Upload, FileText, CheckCircle, AlertCircle, Download } from "lucide-react";

interface CsvUploadResult {
  success: boolean;
  message: string;
  imported?: number;
  errors?: string[];
}

// Helper function to localize error messages to Swedish
const localizeErrorMessage = (errorMessage: string): string => {
  const translations: Record<string, string> = {
    'Invalid personal number format. Use YYYYMMDD-XXXX': 'Ogiltigt personnummerformat. Använd YYYYMMDD-XXXX',
    'Invalid ownership percentage. Must be between 0.01 and 100': 'Ogiltig ägarandel. Måste vara mellan 0,01 och 100',
    'Name is required': 'Namn krävs',
    'Total ownership': 'Total ägarandel',
    'exceeds 100%': 'överstiger 100%',
    'Combined ownership with existing co-owners': 'Kombinerad ägarandel med befintliga delägare',
    'would exceed 100%': 'skulle överstiga 100%',
    'Missing required columns': 'Saknade obligatoriska kolumner',
  };

  let localizedMessage = errorMessage;
  for (const [english, swedish] of Object.entries(translations)) {
    localizedMessage = localizedMessage.replace(new RegExp(english, 'gi'), swedish);
  }
  return localizedMessage;
};

export default function CsvUploadForm() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('csvFile', file);
      
      const response = await fetch('/api/co-owners/import-csv', {
        method: 'POST',
        body: formData,
        credentials: 'include', // Include session cookies
      });
      
      const data = await response.json();
      
      // If response is not ok, throw an error with the response data
      if (!response.ok) {
        const error = new Error(data.message || 'CSV import failed');
        (error as any).responseData = data;
        throw error;
      }
      
      return data;
    },
    onSuccess: (data: CsvUploadResult) => {
      if (data.success) {
        // Check for partial success (some rows failed during import)
        if (data.errors && data.errors.length > 0) {
          // Partial success - some imported, some failed
          toast({
            title: "Delvis import",
            description: `${data.imported} delägare importerade. ${data.errors.length} rader misslyckades.`,
            variant: "destructive",
          });
          // Don't clear file so user can review and fix errors
        } else {
          // Complete success
          toast({
            title: "CSV importerad",
            description: `${data.imported} delägare har importerats framgångsrikt`,
          });
          setSelectedFile(null);
        }
        queryClient.invalidateQueries({ queryKey: ['/api/co-owners'] });
      } else {
        // Complete failure
        const errorDetails = data.errors?.length 
          ? data.errors.slice(0, 3).map(localizeErrorMessage).join("; ") + (data.errors.length > 3 ? "..." : "")
          : localizeErrorMessage(data.message || "");
        
        toast({
          title: "Import misslyckades",
          description: errorDetails,
          variant: "destructive",
        });
      }
    },
    onError: (error: any) => {
      let errorMessage = error.message || "Ett fel uppstod vid CSV import";
      let errorDetails = "";
      
      // Extract detailed error information from the response data
      if (error.responseData) {
        errorMessage = localizeErrorMessage(error.responseData.message || errorMessage);
        if (error.responseData.errors && Array.isArray(error.responseData.errors)) {
          errorDetails = error.responseData.errors.slice(0, 3).map(localizeErrorMessage).join("; ") + 
            (error.responseData.errors.length > 3 ? "..." : "");
        }
      }
      
      toast({
        title: "Import fel",
        description: errorDetails || errorMessage,
        variant: "destructive",
      });
    },
  });

  const handleFileSelect = (file: File) => {
    const isValidType = file.type === 'text/csv' || 
                        file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
                        file.type === 'application/vnd.ms-excel' ||
                        file.name.endsWith('.csv') || 
                        file.name.endsWith('.xlsx') || 
                        file.name.endsWith('.xls');
    
    if (!isValidType) {
      toast({
        title: "Fel filtyp",
        description: "Endast CSV och Excel-filer (.csv, .xlsx, .xls) är tillåtna",
        variant: "destructive",
      });
      return;
    }
    
    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      toast({
        title: "Fil för stor",
        description: "Filen får max vara 5MB",
        variant: "destructive",
      });
      return;
    }
    
    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      handleFileSelect(files[0]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileSelect(files[0]);
    }
  };

  const downloadTemplate = () => {
    // Generate template with 7 years (current year and 6 previous)
    const currentYear = new Date().getFullYear();
    const years = Array.from({ length: 7 }, (_, i) => currentYear - i);
    const headers = ['namn', 'personnummer', ...years.map(y => y.toString())];
    
    // Example rows
    const row1 = ['Anna Andersson', '19901215-1234', ...years.map((_, i) => i === 0 ? '45.5' : (i <= 2 ? '45.0' : ''))];
    const row2 = ['Per Persson', '19850320-5678', ...years.map((_, i) => i === 0 ? '54.5' : (i <= 2 ? '55.0' : ''))];
    
    const csvContent = [headers.join(','), row1.join(','), row2.join(',')].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'delägare_mall.csv';
    link.click();
  };

  const handleUpload = () => {
    if (selectedFile) {
      uploadMutation.mutate(selectedFile);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Upload className="h-5 w-5" />
          <span>Importera delägare från fil</span>
        </CardTitle>
        <CardDescription>
          Ladda upp en CSV- eller Excel-fil (.csv, .xlsx, .xls) med delägare för att importera flera delägare samtidigt
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Download Template */}
        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
          <div className="flex items-center space-x-2">
            <FileText className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm">Behöver du en mall?</span>
          </div>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={downloadTemplate}
            data-testid="button-download-template"
          >
            <Download className="h-4 w-4 mr-1" />
            Ladda ner mall
          </Button>
        </div>

        {/* File Upload Area */}
        <div
          className={`relative border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
            dragActive 
              ? 'border-primary bg-primary/5' 
              : 'border-muted-foreground/25 hover:border-muted-foreground/50'
          }`}
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
        >
          {selectedFile ? (
            <div className="space-y-2">
              <CheckCircle className="h-8 w-8 text-green-500 mx-auto" />
              <p className="font-medium">{selectedFile.name}</p>
              <p className="text-sm text-muted-foreground">
                {(selectedFile.size / 1024).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} KB
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <Upload className="h-8 w-8 text-muted-foreground mx-auto" />
              <p className="font-medium">Dra och släpp en CSV- eller Excel-fil här</p>
              <p className="text-sm text-muted-foreground">eller klicka för att välja fil (.csv, .xlsx, .xls)</p>
            </div>
          )}
          
          <Input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileInput}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            data-testid="input-csv-file"
          />
        </div>

        {/* File Format Info */}
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>Filformat:</strong> Kolumner: namn, personnummer, 2025, 2024, 2023, ...<br />
            <span className="text-sm">
              • Personnummer: 10 eller 12 siffror (bindestreck läggs till automatiskt)<br />
              • Årkolumner: Ägarandel i procent - både "2,08%" och "2,08" fungerar<br />
              • Fungerar med både CSV och Excel (.xlsx, .xls)
            </span>
          </AlertDescription>
        </Alert>

        {/* Upload Button */}
        <div className="flex justify-end space-x-2">
          {selectedFile && (
            <Button
              variant="outline"
              onClick={() => setSelectedFile(null)}
              data-testid="button-clear-file"
            >
              Rensa
            </Button>
          )}
          <Button
            onClick={handleUpload}
            disabled={!selectedFile || uploadMutation.isPending}
            data-testid="button-upload-csv"
          >
            {uploadMutation.isPending ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-primary border-t-transparent mr-2" />
                Importerar...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 mr-2" />
                Importera fil
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}