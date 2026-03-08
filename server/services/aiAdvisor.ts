import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from "@google/generative-ai";

const MODEL_ID = process.env.GEMINI_MODEL || "gemini-2.0-flash";

export interface AiChatMessage {
  role: "user" | "model";
  text: string;
}

export interface ProjectContext {
  taxYear?: number;
  totalIncome?: number;
  totalExpenses?: number;
  totalResult?: number;
  coOwnerCount?: number;
  hasInterestAllocation?: boolean;
}

const SYSTEM_INSTRUCTION = `Du är en expert AI-rådgivare för skatteverkets NE-bilaga för enskilda näringsidkare med fokus på delägda skogsfastigheter i Sverige. Du hjälper användare med:

1. Regler för positiv räntefördelning (baseras på statslåneräntan + 1%)
2. Beräkning av schablonavdrag för egenavgifter (25% av överskottet)
3. Korrekt mappning av bokföringskonton till SRU-koder i NE-bilagan
4. Tolkning av SIE4-filer
5. Frågor om beskattning av skogsbruk och jord- och skogsbruksfastigheter
6. Regler för kapitalunderlag för räntefördelning
7. Expansionsfond och periodiseringsfond (om relevant)

Svar alltid på svenska om inte användaren frågar på annat språk.
Var konkret och hänvisa till aktuella Skatteverket-regler när möjligt.
Om du är osäker, säg det tydligt och rekommendera att användaren kontrollerar med Skatteverket eller en skatterådgivare.
Håll svaren kortfattade och praktiska.`;

export class AiAdvisor {
  private genAI: GoogleGenerativeAI;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY saknas i miljövariabler");
    }
    this.genAI = new GoogleGenerativeAI(apiKey);
  }

  async chat(
    message: string,
    history: AiChatMessage[] = [],
    context?: ProjectContext
  ): Promise<string> {
    const model = this.genAI.getGenerativeModel({
      model: MODEL_ID,
      systemInstruction: SYSTEM_INSTRUCTION,
      safetySettings: [
        { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
        { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
      ],
      generationConfig: {
        maxOutputTokens: 1024,
        temperature: 0.3, // Low temperature for factual tax advice
      },
    });

    // Build context prefix if project data is available
    let contextPrefix = "";
    if (context && Object.keys(context).length > 0) {
      const parts: string[] = [];
      if (context.taxYear) parts.push(`Beskattningsår: ${context.taxYear}`);
      if (context.coOwnerCount !== undefined) parts.push(`Antal delägare: ${context.coOwnerCount}`);
      if (context.totalIncome !== undefined) parts.push(`Totala intäkter: ${Math.round(context.totalIncome).toLocaleString('sv-SE')} kr`);
      if (context.totalExpenses !== undefined) parts.push(`Totala kostnader: ${Math.round(context.totalExpenses).toLocaleString('sv-SE')} kr`);
      if (context.totalResult !== undefined) parts.push(`Resultat: ${Math.round(context.totalResult).toLocaleString('sv-SE')} kr`);
      if (parts.length > 0) {
        contextPrefix = `[Projektkontext: ${parts.join(", ")}]\n\n`;
      }
    }

    const chat = model.startChat({
      history: history.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.text }],
      })),
    });

    const result = await chat.sendMessage(contextPrefix + message);
    return result.response.text();
  }
}

// Singleton with lazy initialization
let advisorInstance: AiAdvisor | null = null;

export function getAiAdvisor(): AiAdvisor {
  if (!advisorInstance) {
    advisorInstance = new AiAdvisor();
  }
  return advisorInstance;
}
