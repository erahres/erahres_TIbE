import { useState, useRef, useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { apiRequest } from "@/lib/queryClient";

interface ChatMessage {
  role: "user" | "model";
  text: string;
}

interface ProjectContext {
  taxYear?: number;
  totalIncome?: number;
  totalExpenses?: number;
  totalResult?: number;
  coOwnerCount?: number;
}

const SUGGESTED_QUESTIONS = [
  "Hur beräknas positiv räntefördelning?",
  "Vad är schablonavdrag för egenavgifter?",
  "Vilka konton hör till NE-bilagan?",
  "Hur fungerar kapitalunderlag?",
];

export default function AiAdvisor() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: project } = useQuery<any>({ queryKey: ["/api/project"] });
  const { data: results = [] } = useQuery<any[]>({
    queryKey: ["/api/results"],
    enabled: isOpen,
  });
  const { data: coOwners = [] } = useQuery<any[]>({
    queryKey: ["/api/co-owners"],
    enabled: isOpen,
  });

  const context: ProjectContext = {
    taxYear: project?.taxYear,
    coOwnerCount: coOwners.length,
    totalIncome: results.reduce((s: number, r: any) => s + (r.neFormData?.income || 0), 0) || undefined,
    totalExpenses: results.reduce((s: number, r: any) => s + (r.neFormData?.expenses || 0), 0) || undefined,
    totalResult: results.reduce((s: number, r: any) => s + (r.neFormData?.result || 0), 0) || undefined,
  };

  const chatMutation = useMutation({
    mutationFn: async (message: string) => {
      const res = await apiRequest("POST", "/api/ai/chat", {
        message,
        history: history.slice(-10),
        context,
      });
      return res.json();
    },
    onSuccess: (data, variables) => {
      setHistory(prev => [
        ...prev,
        { role: "user", text: variables },
        { role: "model", text: data.response },
      ]);
    },
  });

  const handleSend = () => {
    const msg = input.trim();
    if (!msg || chatMutation.isPending) return;
    setInput("");
    chatMutation.mutate(msg);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history, chatMutation.isPending]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => textareaRef.current?.focus(), 100);
    }
  }, [isOpen]);

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setIsOpen(v => !v)}
        aria-label="Öppna AI-skatterådgivare"
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 transition-all duration-200 flex items-center justify-center text-xl"
        title="AI-skatterådgivare"
      >
        {isOpen ? "✕" : "🤖"}
      </button>

      {/* Chat panel */}
      {isOpen && (
        <div className="fixed bottom-24 right-6 z-50 w-[380px] max-w-[calc(100vw-2rem)] bg-background border border-border rounded-xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-primary text-primary-foreground">
            <div>
              <div className="font-semibold text-sm">AI-skatterådgivare</div>
              <div className="text-xs opacity-75">NE-bilaga &amp; Skogsbruk</div>
            </div>
            <Badge variant="secondary" className="text-xs">Gemini AI</Badge>
          </div>

          {/* Messages */}
          <ScrollArea className="flex-1 max-h-80" ref={scrollRef as any}>
            <div className="p-4 space-y-3">
              {history.length === 0 && !chatMutation.isPending && (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground text-center">
                    Fråga om NE-bilagan, räntefördelning, egenavgifter och skogsbruksskatt.
                  </p>
                  <div className="space-y-2">
                    {SUGGESTED_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        onClick={() => { setInput(q); textareaRef.current?.focus(); }}
                        className="w-full text-left text-xs px-3 py-2 rounded-lg border border-border hover:bg-accent transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {history.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {chatMutation.isPending && (
                <div className="flex justify-start">
                  <div className="bg-muted rounded-lg px-3 py-2 text-sm text-muted-foreground animate-pulse">
                    Tänker…
                  </div>
                </div>
              )}

              {chatMutation.isError && (
                <div className="text-xs text-destructive text-center px-2">
                  {(chatMutation.error as any)?.message || "Något gick fel. Försök igen."}
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Input */}
          <div className="border-t border-border p-3 flex gap-2 items-end">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ställ en skattefråga…"
              className="text-sm resize-none min-h-[40px] max-h-[100px]"
              rows={1}
              disabled={chatMutation.isPending}
            />
            <Button
              size="sm"
              onClick={handleSend}
              disabled={!input.trim() || chatMutation.isPending}
              aria-label="Skicka"
            >
              ↑
            </Button>
          </div>

          {history.length > 0 && (
            <div className="px-3 pb-2">
              <button
                onClick={() => setHistory([])}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Rensa konversation
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
