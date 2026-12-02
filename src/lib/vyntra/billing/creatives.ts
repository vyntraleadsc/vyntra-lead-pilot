// Ponto de integração reservado para o módulo de criativos com IA (Vyntra 2.0).
//
// Nesta versão nenhuma chamada a API de geração de imagens é feita.
// Quando o módulo entrar:
//   1. Defina CREATIVES_ENABLED como true.
//   2. Implemente `generateCreative` chamando o provedor de imagens escolhido,
//      com a chave lida de process.env (nunca exposta ao cliente).
//   3. Cada geração bem-sucedida deve chamar recordUsage(companyId, "creative_images", 1)
//      em billing/service.ts, que já checa a franquia do plano (hoje zero).
//   4. Formatos: 9:16 para stories, 16:9 para banners, 1:1 para cards e avatares.

export const CREATIVES_ENABLED = false;

export interface CreativeGenerationRequest {
  companyId: string;
  prompt: string;
  aspectRatio: "9:16" | "16:9" | "1:1";
  quantity: number;
}

export interface CreativeGenerationResult {
  imageUrls: string[];
}

export class CreativesNotAvailableError extends Error {
  constructor() {
    super("Criativos com IA estarão disponíveis no Vyntra 2.0.");
    this.name = "CreativesNotAvailableError";
  }
}

export async function generateCreative(
  _request: CreativeGenerationRequest,
): Promise<CreativeGenerationResult> {
  throw new CreativesNotAvailableError();
}
