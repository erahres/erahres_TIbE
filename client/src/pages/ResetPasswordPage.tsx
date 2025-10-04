import { useEffect } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Loader2, TreePine, CheckCircle2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, "Lösenord måste vara minst 6 tecken"),
  confirmPassword: z.string().min(6, "Lösenord måste vara minst 6 tecken"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Lösenorden matchar inte",
  path: ["confirmPassword"],
});

type ResetPasswordForm = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordPage() {
  const searchParams = useSearch();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const token = new URLSearchParams(searchParams).get('token');

  const form = useForm<ResetPasswordForm>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      newPassword: "",
      confirmPassword: "",
    },
  });

  // Verify token on load
  const { data: tokenValid, isLoading: verifying, error: verifyError } = useQuery({
    queryKey: ['/api/password-reset/verify', token],
    queryFn: async () => {
      const response = await apiRequest("POST", "/api/password-reset/verify", { token });
      return response.json();
    },
    enabled: !!token,
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: async (data: ResetPasswordForm) => {
      const response = await apiRequest("POST", "/api/password-reset/reset", {
        token,
        newPassword: data.newPassword,
      });
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Lösenordet har återställts!",
        description: "Du kan nu logga in med ditt nya lösenord",
      });
      setTimeout(() => setLocation("/auth"), 2000);
    },
    onError: (error: any) => {
      toast({
        title: "Ett fel uppstod",
        description: error.message || "Kunde inte återställa lösenordet",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: ResetPasswordForm) => {
    mutation.mutate(data);
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 via-emerald-50 to-teal-50 dark:from-green-950 dark:via-emerald-950 dark:to-teal-950 flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardHeader className="text-center">
            <CardTitle>Ogiltig länk</CardTitle>
            <CardDescription>
              Ingen återställningstoken hittades
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/forgot-password">
              <Button className="w-full">
                Begär ny återställningslänk
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (verifying) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 via-emerald-50 to-teal-50 dark:from-green-950 dark:via-emerald-950 dark:to-teal-950 flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardHeader className="text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
            <CardTitle>Verifierar återställningslänk...</CardTitle>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (verifyError || !tokenValid?.valid) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 via-emerald-50 to-teal-50 dark:from-green-950 dark:via-emerald-950 dark:to-teal-950 flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardHeader className="text-center">
            <CardTitle>Ogiltig eller utgången länk</CardTitle>
            <CardDescription>
              Återställningslänken är ogiltig eller har gått ut
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Link href="/forgot-password">
              <Button className="w-full">
                Begär ny återställningslänk
              </Button>
            </Link>
            <Link href="/auth">
              <Button variant="outline" className="w-full">
                Tillbaka till inloggning
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (mutation.isSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 via-emerald-50 to-teal-50 dark:from-green-950 dark:via-emerald-950 dark:to-teal-950 flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardHeader className="text-center">
            <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto mb-2" />
            <CardTitle>Lösenordet har återställts!</CardTitle>
            <CardDescription>
              Du omdirigeras till inloggningssidan...
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-emerald-50 to-teal-50 dark:from-green-950 dark:via-emerald-950 dark:to-teal-950">
      <div className="container mx-auto px-4 py-8">
        <div className="grid lg:grid-cols-2 gap-8 items-center min-h-screen">
          <div className="space-y-6">
            <div className="flex items-center space-x-3">
              <TreePine className="h-10 w-10 text-green-600" />
              <h1 className="text-3xl font-bold text-green-800 dark:text-green-200">
                IbE Deklaration
              </h1>
            </div>
            
            <div className="space-y-4 text-lg text-gray-700 dark:text-gray-300">
              <p className="text-xl font-semibold text-green-700 dark:text-green-300">
                Sätt nytt lösenord
              </p>
              
              <p>
                Ange ditt nya lösenord nedan. Lösenordet måste vara minst 6 tecken långt.
              </p>
            </div>
          </div>

          <div className="max-w-md mx-auto w-full">
            <Card>
              <CardHeader className="text-center">
                <CardTitle>Återställ lösenord</CardTitle>
                <CardDescription>
                  Ange ditt nya lösenord
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="newPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nytt lösenord</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              type="password"
                              data-testid="input-new-password"
                              placeholder="Minst 6 tecken"
                              disabled={mutation.isPending}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="confirmPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bekräfta lösenord</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              type="password"
                              data-testid="input-confirm-password"
                              placeholder="Ange lösenordet igen"
                              disabled={mutation.isPending}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <Button
                      type="submit"
                      className="w-full"
                      data-testid="button-reset-password"
                      disabled={mutation.isPending}
                    >
                      {mutation.isPending && (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      )}
                      Återställ lösenord
                    </Button>

                    <div className="text-center">
                      <Link href="/auth">
                        <Button variant="link" data-testid="link-back-to-login">
                          Tillbaka till inloggning
                        </Button>
                      </Link>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
