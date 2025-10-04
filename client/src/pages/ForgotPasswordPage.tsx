import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Loader2, TreePine } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const forgotPasswordSchema = z.object({
  username: z.string().min(1, "Användarnamn krävs"),
});

type ForgotPasswordForm = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const [, setLocation] = useLocation();
  const [resetToken, setResetToken] = useState<string | null>(null);
  const { toast } = useToast();

  const form = useForm<ForgotPasswordForm>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      username: "",
    },
  });

  const mutation = useMutation({
    mutationFn: async (data: ForgotPasswordForm) => {
      const response = await apiRequest("POST", "/api/password-reset/request", data);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Återställningsinstruktioner skickade",
        description: "Om kontot finns kommer återställningsinstruktioner skickas",
      });
      // In production: User would receive email with reset link
      // For development: Admin can see token in server logs
      setResetToken("development-mode");
    },
    onError: () => {
      toast({
        title: "Ett fel uppstod",
        description: "Kunde inte skapa återställningslänk",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: ForgotPasswordForm) => {
    mutation.mutate(data);
  };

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
                Återställ ditt lösenord
              </p>
              
              <p>
                Ange ditt användarnamn så skapar vi en återställningslänk åt dig.
              </p>
            </div>
          </div>

          <div className="max-w-md mx-auto w-full">
            <Card>
              <CardHeader className="text-center">
                <CardTitle>Glömt lösenord</CardTitle>
                <CardDescription>
                  Ange ditt användarnamn för att återställa lösenordet
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!resetToken ? (
                  <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                      <FormField
                        control={form.control}
                        name="username"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Användarnamn</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                data-testid="input-username"
                                placeholder="Ditt användarnamn"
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
                        data-testid="button-request-reset"
                        disabled={mutation.isPending}
                      >
                        {mutation.isPending && (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        )}
                        Skicka återställningslänk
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
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                      <p className="text-sm text-blue-800 dark:text-blue-200 mb-2 font-semibold">
                        Begäran mottagen
                      </p>
                      <p className="text-sm text-blue-800 dark:text-blue-200">
                        Om kontot finns har återställningsinstruktioner skickats.
                      </p>
                      <p className="text-xs text-blue-700 dark:text-blue-300 mt-2">
                        <strong>Utvecklingsläge:</strong> Återställningslänken finns i serverloggarna. 
                        I produktion skickas länken via e-post.
                      </p>
                    </div>

                    <div className="text-center">
                      <Link href="/auth">
                        <Button variant="default" className="w-full" data-testid="link-back-to-login">
                          Tillbaka till inloggning
                        </Button>
                      </Link>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
