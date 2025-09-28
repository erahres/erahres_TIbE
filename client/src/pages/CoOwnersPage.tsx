import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import ProgressIndicator from "@/components/layout/ProgressIndicator";
import AddCoOwnerForm from "@/components/co-owners/AddCoOwnerForm";
import CsvUploadForm from "@/components/co-owners/CsvUploadForm";
import ValidationSummary from "@/components/co-owners/ValidationSummary";
import CoOwnersList from "@/components/co-owners/CoOwnersList";

interface CoOwner {
  id: string;
  name: string;
  personalNumber: string;
  ownershipPercentage: string;
}

export default function CoOwnersPage() {
  const { data: coOwners = [], isLoading } = useQuery<CoOwner[]>({
    queryKey: ['/api/co-owners'],
  });

  const totalOwnership = coOwners.reduce((sum, owner) => sum + parseFloat(owner.ownershipPercentage), 0);
  const isValid = Math.abs(totalOwnership - 100) < 0.01;

  const progressSteps = [
    { number: 1, label: "Delägare", isActive: true },
    { number: 2, label: "Import", isCompleted: isValid },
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
          Hantera delägare och deras ägarandelar i skogsfastigheten
        </p>
      </div>

      <ProgressIndicator steps={progressSteps} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
          <AddCoOwnerForm />
          <CsvUploadForm />
        </div>
        <ValidationSummary 
          totalOwnership={totalOwnership} 
          coOwnerCount={coOwners.length} 
        />
      </div>

      <CoOwnersList coOwners={coOwners} totalOwnership={totalOwnership} />

      <div className="flex items-center justify-between">
        <Button variant="ghost" data-testid="button-back">
          <i className="fas fa-arrow-left mr-2"></i>
          Tillbaka
        </Button>
        
        <div className="flex items-center space-x-3">
          <Button variant="secondary" data-testid="button-save">
            <i className="fas fa-save mr-2"></i>
            Spara delägare
          </Button>
          
          <Link href="/sie-import">
            <Button 
              disabled={!isValid}
              data-testid="button-next"
            >
              Nästa: Import SIE-fil
              <i className="fas fa-arrow-right ml-2"></i>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
