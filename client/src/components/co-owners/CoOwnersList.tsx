import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { formatPercent, formatNumber } from "@/lib/format";

interface CoOwner {
  id: string;
  name: string;
  personalNumber: string;
  ownershipPercentage: string;
}

interface CoOwnersListProps {
  coOwners: CoOwner[];
  totalOwnership: number;
}

export default function CoOwnersList({ coOwners, totalOwnership }: CoOwnersListProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const deleteCoOwnerMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/co-owners/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/co-owners'] });
      toast({
        title: "Delägare borttagen",
        description: "Delägaren har tagits bort från listan",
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

  const handleDelete = (id: string) => {
    if (window.confirm("Är du säker på att du vill ta bort denna delägare?")) {
      deleteCoOwnerMutation.mutate(id);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map(n => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <i className="fas fa-users text-primary"></i>
            <span>Registrerade delägare</span>
          </div>
          <div className="text-sm text-muted-foreground" data-testid="text-co-owners-count">
            {coOwners.length} delägare
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Namn</TableHead>
              <TableHead>Personnummer</TableHead>
              <TableHead className="text-right">Ägarandel</TableHead>
              <TableHead className="text-center">Åtgärder</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {coOwners.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                  Inga delägare har lagts till ännu
                </TableCell>
              </TableRow>
            ) : (
              coOwners.map((owner) => (
                <TableRow key={owner.id} data-testid={`row-co-owner-${owner.id}`}>
                  <TableCell>
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                        <span className="text-sm font-medium text-primary">
                          {getInitials(owner.name)}
                        </span>
                      </div>
                      <span className="font-medium text-foreground">{owner.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-sm text-muted-foreground">
                    {owner.personalNumber}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge variant="secondary" data-testid={`badge-ownership-${owner.id}`}>
                      {formatPercent(parseFloat(owner.ownershipPercentage), 1)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center space-x-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        data-testid={`button-edit-${owner.id}`}
                      >
                        <i className="fas fa-edit text-sm"></i>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(owner.id)}
                        className="text-destructive hover:text-destructive/80"
                        data-testid={`button-delete-${owner.id}`}
                      >
                        <i className="fas fa-trash text-sm"></i>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
          {coOwners.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2} className="font-medium">
                  Total
                </TableCell>
                <TableCell className="text-right">
                  <Badge 
                    variant={Math.abs(totalOwnership - 100) < 0.01 ? "default" : "secondary"}
                    data-testid="badge-total-ownership"
                  >
                    {formatPercent(totalOwnership, 1)}
                  </Badge>
                </TableCell>
                <TableCell></TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </CardContent>
    </Card>
  );
}
