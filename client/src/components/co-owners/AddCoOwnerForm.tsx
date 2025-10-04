import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const coOwnerFormSchema = z.object({
  name: z.string().min(1, "Namn krävs"),
  personalNumber: z.string().regex(/^\d{6,8}-\d{4}$/, "Format: YYYYMMDD-XXXX (Svenskt) eller XXXXXX-XXXX (Internationellt)"),
  ownershipPercentage: z.number().min(0.01, "Minst 0.01%").max(100, "Max 100%"),
});

type CoOwnerFormData = z.infer<typeof coOwnerFormSchema>;

export default function AddCoOwnerForm() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<CoOwnerFormData>({
    resolver: zodResolver(coOwnerFormSchema),
    defaultValues: {
      name: "",
      personalNumber: "",
      ownershipPercentage: 0,
    },
  });

  const createCoOwnerMutation = useMutation({
    mutationFn: async (data: CoOwnerFormData) => {
      const response = await apiRequest("POST", "/api/co-owners", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/co-owners'] });
      form.reset();
      toast({
        title: "Delägare tillagd",
        description: "Delägaren har lagts till i listan",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Fel",
        description: error.message || "Kunde inte lägga till delägare",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: CoOwnerFormData) => {
    createCoOwnerMutation.mutate(data);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <i className="fas fa-user-plus text-primary"></i>
          <span>Lägg till delägare</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label htmlFor="name">Namn</Label>
            <Input
              id="name"
              placeholder="Förnamn Efternamn"
              {...form.register("name")}
              data-testid="input-name"
            />
            {form.formState.errors.name && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.name.message}
              </p>
            )}
          </div>
          
          <div>
            <Label htmlFor="personalNumber">Personnummer</Label>
            <Input
              id="personalNumber"
              placeholder="YYYYMMDD-XXXX"
              {...form.register("personalNumber")}
              data-testid="input-personal-number"
            />
            <p className="text-xs text-muted-foreground mt-1">Format: YYYYMMDD-XXXX</p>
            {form.formState.errors.personalNumber && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.personalNumber.message}
              </p>
            )}
          </div>
          
          <div>
            <Label htmlFor="ownershipPercentage">Ägarandel (%)</Label>
            <Input
              id="ownershipPercentage"
              type="number"
              placeholder="0.00"
              min="0"
              max="100"
              step="0.01"
              {...form.register("ownershipPercentage", { valueAsNumber: true })}
              data-testid="input-ownership-percentage"
            />
            {form.formState.errors.ownershipPercentage && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.ownershipPercentage.message}
              </p>
            )}
          </div>
          
          <Button
            type="submit"
            className="w-full"
            disabled={createCoOwnerMutation.isPending}
            data-testid="button-add-co-owner"
          >
            {createCoOwnerMutation.isPending ? (
              "Lägger till..."
            ) : (
              <>
                <i className="fas fa-plus mr-2"></i>
                Lägg till delägare
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
