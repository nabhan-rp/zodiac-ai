export type SourceMode = 'korpus' | 'dokumen' | 'web' | 'murni';
export type ReasoningMode = 'fast' | 'low' | 'high' | 'hard';
export type GroundingProvider = 'google' | 'brave';
export type ModelProviderKind = 'auto' | 'workers-ai' | 'gemini-free' | 'huggingface' | 'self-hosted';

export interface AiModelOption {
  id: string;
  label: string;
  shortLabel: string;
  provider: ModelProviderKind;
  category: 'auto' | 'fast' | 'reasoning' | 'coding' | 'custom';
  workersAiFormat?: 'chat' | 'responses';
  supportsReasoningEffort?: boolean;
  description: string;
}

export interface PresetInstructionOption {
  id: string;
  label: string;
  shortLabel: string;
  directive: string;
}

export const AI_MODEL_CATALOG: readonly AiModelOption[] = [
  {
    id: 'auto',
    label: 'Auto Smart Routing (Dynamic per Turn)',
    shortLabel: 'Auto Smart',
    provider: 'auto',
    category: 'auto',
    description:
      'Memilih model optimal secara otomatis di setiap pesan: ringan untuk tanya cepat, 70B untuk sintesis berat, Qwen Coder untuk kode, dan DeepSeek/QwQ untuk penalaran.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite (Free · Fast)',
    shortLabel: 'Gemini Flash-Lite',
    provider: 'gemini-free',
    category: 'fast',
    description: 'Model Gemini gratis cepat dengan dukungan konteks bilingual ID/EN dan pencarian web.',
  },
  {
    id: '@cf/meta/llama-3.1-8b-instruct-fast',
    label: 'Llama 3.1 8B Fast (Workers AI)',
    shortLabel: 'Llama 3.1 8B',
    provider: 'workers-ai',
    category: 'fast',
    workersAiFormat: 'chat',
    description: 'Sangat cepat & hemat neuron untuk pertanyaan ringan dan obrolan singkat.',
  },
  {
    id: '@cf/google/gemma-3-12b-it',
    label: 'Gemma 3 12B IT (Workers AI)',
    shortLabel: 'Gemma 3 12B',
    provider: 'workers-ai',
    category: 'fast',
    workersAiFormat: 'chat',
    description: 'Keluarga Gemma multilingual halus untuk gaya bahasa reflektif dan editorial.',
  },
  {
    id: '@cf/google/gemma-4-26b-a4b-it',
    label: 'Gemma 4 26B A4B IT (Workers AI)',
    shortLabel: 'Gemma 4 26B',
    provider: 'workers-ai',
    category: 'fast',
    workersAiFormat: 'chat',
    description: 'Arsitektur Gemma 4 MoE hemat neuron untuk penulisan mendalam.',
  },
  {
    id: '@cf/meta/llama-4-scout-17b-16e-instruct',
    label: 'Llama 4 Scout 17B (131K Context)',
    shortLabel: 'Llama 4 Scout',
    provider: 'workers-ai',
    category: 'fast',
    workersAiFormat: 'chat',
    description: 'Konteks sangat panjang untuk dokumen unggahan besar dan rangkuman lintas bab.',
  },
  {
    id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    label: 'Llama 3.3 70B Instruct (Workers AI)',
    shortLabel: 'Llama 3.3 70B',
    provider: 'workers-ai',
    category: 'fast',
    workersAiFormat: 'chat',
    description: 'Kapasitas 70B untuk analisis komparatif sinastri, dekan, dan sintesis multi-sumber.',
  },
  {
    id: '@cf/qwen/qwen2.5-coder-32b-instruct',
    label: 'Qwen 2.5 Coder 32B (Code & Data)',
    shortLabel: 'Qwen Coder 32B',
    provider: 'workers-ai',
    category: 'coding',
    workersAiFormat: 'chat',
    description: 'Spesialis pemrograman, JSON/CSV, rumus astronomi, dan skrip teknis.',
  },
  {
    id: '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b',
    label: 'DeepSeek R1 Distill 32B (Reasoning CoT)',
    shortLabel: 'DeepSeek R1 32B',
    provider: 'workers-ai',
    category: 'reasoning',
    workersAiFormat: 'chat',
    supportsReasoningEffort: true,
    description: 'Penalaran bertahap (Chain-of-Thought) untuk analisis kompleks dan audit logika.',
  },
  {
    id: '@cf/qwen/qwq-32b',
    label: 'QwQ 32B Reasoning (Reasoning CoT)',
    shortLabel: 'QwQ 32B',
    provider: 'workers-ai',
    category: 'reasoning',
    workersAiFormat: 'chat',
    supportsReasoningEffort: true,
    description: 'Model penalaran mendalam untuk perbandingan lintas sistem Tropis vs Sidereal.',
  },
  {
    id: '@cf/openai/gpt-oss-120b',
    label: 'GPT-OSS 120B (Hard Reasoning)',
    shortLabel: 'GPT-OSS 120B',
    provider: 'workers-ai',
    category: 'reasoning',
    workersAiFormat: 'responses',
    supportsReasoningEffort: true,
    description: 'Model penalaran kelas berat untuk analisis multi-aspek dan pembuktian rumit.',
  },
  {
    id: 'hf:Qwen/Qwen2.5-72B-Instruct',
    label: 'Hugging Face · Qwen 2.5 72B',
    shortLabel: 'HF Qwen 72B',
    provider: 'huggingface',
    category: 'custom',
    description: 'Inferensi model terbuka via Hugging Face Router API.',
  },
  {
    id: 'hf:google/gemma-3-27b-it',
    label: 'Hugging Face · Gemma 3 27B IT',
    shortLabel: 'HF Gemma 27B',
    provider: 'huggingface',
    category: 'custom',
    description: 'Gemma 3 27B via Hugging Face Inference API.',
  },
  {
    id: 'unul:self-hosted',
    label: 'Self-Hosted Inference (ai.unul.dev)',
    shortLabel: 'Self-Hosted AI',
    provider: 'self-hosted',
    category: 'custom',
    description: 'Endpoint OpenAI-compatible mandiri untuk model fine-tune pribadi.',
  },
];

export const PRESET_INSTRUCTIONS: readonly PresetInstructionOption[] = [
  {
    id: 'default',
    label: 'Standar Dua Lensa / Balanced Dual-Lens',
    shortLabel: 'Dua Lensa',
    directive:
      'Gunakan pendekatan Dua Lensa Seimbang: presisi simbolik astrologi dipadukan evaluasi ilmiah proporsional dan langkah refleksi praktis.',
  },
  {
    id: 'dekan_dignity',
    label: 'Bedah Dekan, Dignity & Geometri',
    shortLabel: 'Dekan & Dignity',
    directive:
      'Prioritaskan analisis teknis 360°, orb aspek, Essential Dignity (skor Lilly), Dekan Kasdim vs Triplisitas, dan perbandingan Sidereal Lahiri dalam tabel rapi.',
  },
  {
    id: 'audit_ilmiah',
    label: 'Audit Ilmiah & Psikologi Kognitif',
    shortLabel: 'Audit Ilmiah',
    directive:
      'Soroti bukti empiris, mekanisme astronomi nyata, bias kognitif (Forer/Barnum, konfirmasi), dan berikan kerangka refleksi objektif berbasis perilaku.',
  },
  {
    id: 'ringkas_tabel',
    label: 'Ringkas Padat & Tabel Aksi',
    shortLabel: 'Ringkas Tabel',
    directive:
      'Sajikan jawaban super padat: langsung inti dalam poin singkat, satu tabel perbandingan utama, dan 3 langkah refleksi konkret tanpa basa-basi.',
  },
  {
    id: 'refleksi_hangat',
    label: 'Refleksi Emosional & Komunikasi',
    shortLabel: 'Refleksi Hangat',
    directive:
      'Gunakan nada empatik dan tenang; bantu pengguna memetakan pola komunikasi, pemicu stres (shadow), dan kalimat komunikasi sehat tanpa menghakimi.',
  },
];

export interface AvailableProviders {
  hasWorkersAi: boolean;
  hasGemini: boolean;
  hasHuggingFace: boolean;
  hasSelfHosted: boolean;
}

export interface SmartRouteDecision {
  modelId: string;
  provider: Exclude<ModelProviderKind, 'auto'>;
  modelLabel: string;
  reasoningEffort: 'none' | 'low' | 'medium' | 'high';
  routeReason: string;
  isAutoRouted: boolean;
}

export function normalizeSourceMode(raw: unknown): SourceMode {
  if (raw === 'korpus' || raw === 'dokumen' || raw === 'web' || raw === 'murni') {
    return raw;
  }
  return 'korpus';
}

export function normalizeReasoningMode(raw: unknown): ReasoningMode {
  if (raw === 'fast' || raw === 'low' || raw === 'high' || raw === 'hard') {
    return raw;
  }
  return 'fast';
}

export function normalizeGroundingProvider(raw: unknown): GroundingProvider {
  return raw === 'brave' ? 'brave' : 'google';
}

export function getReasoningPromptDirective(mode: ReasoningMode): string {
  switch (mode) {
    case 'low':
      return 'Mode Penalaran Low: Susun langkah analisis ringkas dan terverifikasi sebelum menyimpulkan.';
    case 'high':
      return 'Mode Penalaran High: Urai hubungan sebab-akibat, bandingkan sudut pandang, cek konsistensi angka/fakta, lalu rangkum kesimpulan terstruktur.';
    case 'hard':
      return 'Mode Penalaran Hard: Lakukan analisis mendalam multi-lapis (struktur, kontradiksi, verifikasi batas/edge-case, dan sintesis terperinci) dengan ketelitian maksimal.';
    default:
      return '';
  }
}

export function resolveSmartModel(params: {
  requestedModelId: string;
  prompt: string;
  reasoningMode: ReasoningMode;
  sourceMode: SourceMode;
  historyCount: number;
  hasUploadedDocs: boolean;
  providers: AvailableProviders;
}): SmartRouteDecision {
  const {
    requestedModelId,
    prompt,
    reasoningMode,
    sourceMode,
    historyCount,
    hasUploadedDocs,
    providers,
  } = params;

  const mapEffort = (mode: ReasoningMode): 'none' | 'low' | 'medium' | 'high' => {
    if (mode === 'low') return 'low';
    if (mode === 'high') return 'medium';
    if (mode === 'hard') return 'high';
    return 'none';
  };

  if (requestedModelId && requestedModelId !== 'auto') {
    const found = AI_MODEL_CATALOG.find((m) => m.id === requestedModelId);
    if (found && found.provider !== 'auto') {
      const available =
        (found.provider === 'workers-ai' && providers.hasWorkersAi) ||
        (found.provider === 'gemini-free' && providers.hasGemini) ||
        (found.provider === 'huggingface' && providers.hasHuggingFace) ||
        (found.provider === 'self-hosted' && providers.hasSelfHosted);
      if (available) {
        return {
          modelId: found.id,
          provider: found.provider,
          modelLabel: found.shortLabel,
          reasoningEffort: mapEffort(reasoningMode),
          routeReason: `Model pilihan pengguna (${found.shortLabel})`,
          isAutoRouted: false,
        };
      }
      if (providers.hasGemini) {
        return {
          modelId: 'gemini-3.5-flash-lite',
          provider: 'gemini-free',
          modelLabel: 'Gemini Flash-Lite',
          reasoningEffort: mapEffort(reasoningMode),
          routeReason: `Dialihkan ke Gemini Flash-Lite karena penyedia ${found.shortLabel} belum aktif di lingkungan ini`,
          isAutoRouted: true,
        };
      }
    }
  }

  const text = prompt.trim();
  const isCodingTask =
    /```|\b(kode|code|typescript|javascript|python|sql|json|regex|fungsi|function|script|api|algorithm|algoritma|html|css|wrangler)\b/i.test(
      text,
    );
  const isHardReasoning =
    reasoningMode === 'hard' ||
    /\b(buktikan|audit mendalam|bandingkan semua|derivasi|kontradiksi|evaluasi kritis|analisis menyeluruh|step by step|langkah demi langkah|hitung semua|prove|deep audit)\b/i.test(
      text,
    );
  const isMediumReasoning =
    reasoningMode === 'high' ||
    reasoningMode === 'low' ||
    /\b(mengapa|kenapa|bandingkan|perbedaan|sinastri|dignity|sidereal|ayanamsa|out-of-sign|dekan|kasdim|triplisitas|evaluasi|hipotesis|compare|why|difference)\b/i.test(
      text,
    );
  const isHeavyContext =
    text.length > 260 || historyCount >= 8 || hasUploadedDocs || sourceMode === 'dokumen';

  if (providers.hasWorkersAi) {
    if (isCodingTask) {
      return {
        modelId: '@cf/qwen/qwen2.5-coder-32b-instruct',
        provider: 'workers-ai',
        modelLabel: 'Qwen Coder 32B',
        reasoningEffort: mapEffort(reasoningMode),
        routeReason: 'Auto: tugas kode/struktur data dialihkan ke Qwen 2.5 Coder 32B',
        isAutoRouted: true,
      };
    }
    if (isHardReasoning) {
      return {
        modelId: '@cf/openai/gpt-oss-120b',
        provider: 'workers-ai',
        modelLabel: 'GPT-OSS 120B',
        reasoningEffort: 'high',
        routeReason: 'Auto: penalaran berat dialihkan ke GPT-OSS 120B',
        isAutoRouted: true,
      };
    }
    if (isMediumReasoning) {
      const targetId =
        reasoningMode === 'high'
          ? '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b'
          : '@cf/qwen/qwq-32b';
      const targetLabel = reasoningMode === 'high' ? 'DeepSeek R1 32B' : 'QwQ 32B';
      return {
        modelId: targetId,
        provider: 'workers-ai',
        modelLabel: targetLabel,
        reasoningEffort: mapEffort(reasoningMode === 'fast' ? 'low' : reasoningMode),
        routeReason: `Auto: pertanyaan analitis/penalaran dialihkan ke ${targetLabel}`,
        isAutoRouted: true,
      };
    }
    if (isHeavyContext) {
      return {
        modelId:
          sourceMode === 'dokumen'
            ? '@cf/meta/llama-4-scout-17b-16e-instruct'
            : '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
        provider: 'workers-ai',
        modelLabel: sourceMode === 'dokumen' ? 'Llama 4 Scout' : 'Llama 3.3 70B',
        reasoningEffort: mapEffort(reasoningMode),
        routeReason:
          sourceMode === 'dokumen'
            ? 'Auto: konteks dokumen panjang dialihkan ke Llama 4 Scout (131K)'
            : 'Auto: sintesis kompleks dialihkan ke Llama 3.3 70B',
        isAutoRouted: true,
      };
    }
    const useGemma = /\b(refleksi|puisi|saran|hangat|cerita|komunikasi|reflection|advice)\b/i.test(text);
    return {
      modelId: useGemma ? '@cf/google/gemma-3-12b-it' : '@cf/meta/llama-3.1-8b-instruct-fast',
      provider: 'workers-ai',
      modelLabel: useGemma ? 'Gemma 3 12B' : 'Llama 3.1 8B',
      reasoningEffort: 'none',
      routeReason: useGemma
        ? 'Auto: gaya reflektif ringan dialihkan ke Gemma 3 12B'
        : 'Auto: pertanyaan ringan cepat dialihkan ke Llama 3.1 8B Fast',
      isAutoRouted: true,
    };
  }

  if (isCodingTask && providers.hasSelfHosted) {
    return {
      modelId: 'unul:self-hosted',
      provider: 'self-hosted',
      modelLabel: 'Self-Hosted AI',
      reasoningEffort: mapEffort(reasoningMode),
      routeReason: 'Auto: tugas teknis dialihkan ke endpoint inferensi mandiri',
      isAutoRouted: true,
    };
  }
  if (isHardReasoning && providers.hasHuggingFace) {
    return {
      modelId: 'hf:Qwen/Qwen2.5-72B-Instruct',
      provider: 'huggingface',
      modelLabel: 'HF Qwen 72B',
      reasoningEffort: 'high',
      routeReason: 'Auto: penalaran berat dialihkan ke Hugging Face Qwen 72B',
      isAutoRouted: true,
    };
  }
  if (providers.hasGemini) {
    const tierNote = isHardReasoning
      ? 'Penalaran Hard'
      : isMediumReasoning
        ? 'Penalaran Terstruktur'
        : isCodingTask
          ? 'Mode Teknis'
          : 'Respon Cepat';
    return {
      modelId: 'gemini-3.5-flash-lite',
      provider: 'gemini-free',
      modelLabel: 'Gemini Flash-Lite',
      reasoningEffort: mapEffort(reasoningMode),
      routeReason: `Auto (${tierNote}): dijalankan pada Gemini 3.5 Flash-Lite`,
      isAutoRouted: true,
    };
  }
  if (providers.hasHuggingFace) {
    return {
      modelId: 'hf:google/gemma-3-27b-it',
      provider: 'huggingface',
      modelLabel: 'HF Gemma 27B',
      reasoningEffort: mapEffort(reasoningMode),
      routeReason: 'Auto: dijalankan pada Hugging Face Gemma 3 27B',
      isAutoRouted: true,
    };
  }
  return {
    modelId: 'unul:self-hosted',
    provider: 'self-hosted',
    modelLabel: 'Self-Hosted AI',
    reasoningEffort: mapEffort(reasoningMode),
    routeReason: 'Auto: dijalankan pada endpoint inferensi mandiri',
    isAutoRouted: true,
  };
}
