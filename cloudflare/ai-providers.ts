import { EdgeEnv } from './cloudflare-types';
import { EdgeSemanticHit } from '../src/lib/rag-engine';
import { SmartRouteDecision, AI_MODEL_CATALOG } from '../src/lib/ai-router';

export interface ProviderChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface WebSourceItem {
  title: string;
  url: string;
  snippet?: string;
}

export interface ModelCompletionResult {
  reply: string;
  reasoningTrace?: string;
  webSources: WebSourceItem[];
  modelUsed: string;
  providerUsed: string;
}

function splitThinkTags(raw: string): { reply: string; reasoningTrace?: string } {
  const match = raw.match(/<think>([\s\S]*?)<\/think>([\s\S]*)/i);
  if (!match) {
    return { reply: raw.trim() };
  }
  return {
    reasoningTrace: match[1].trim(),
    reply: match[2].trim() || raw.replace(/<\/?think>/gi, '').trim(),
  };
}

export async function verifyTurnstileToken(
  env: EdgeEnv,
  token: string | undefined,
  remoteIp?: string,
): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token || token.trim().length < 8) return false;

  try {
    const form = new URLSearchParams();
    form.set('secret', env.TURNSTILE_SECRET_KEY);
    form.set('response', token.trim());
    if (remoteIp) form.set('remoteip', remoteIp);

    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!resp.ok) return false;
    const data = (await resp.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

export async function queryHybridCloudflareRag(
  env: EdgeEnv,
  query: string,
): Promise<EdgeSemanticHit[]> {
  const hits: EdgeSemanticHit[] = [];

  if (env.CF_ACCOUNT_ID && env.CF_AI_SEARCH_INDEX && env.CF_API_TOKEN) {
    try {
      const resp = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/autorag/rags/${encodeURIComponent(env.CF_AI_SEARCH_INDEX)}/search`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.CF_API_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ query, max_num_results: 4 }),
        },
      );
      if (resp.ok) {
        const json = (await resp.json()) as {
          result?: { data?: { file_id?: string; filename?: string; score?: number; content?: { text?: string }[] }[] };
        };
        for (const item of json.result?.data ?? []) {
          const text = (item.content ?? []).map((c) => c.text ?? '').join('\n').trim();
          if (!text) continue;
          hits.push({
            id: `ais-${item.file_id ?? hits.length}`,
            title: (item.filename ?? 'Referensi Pustaka Awan').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
            category: 'Pustaka Awan',
            text,
            score: Number(item.score ?? 0.8),
            source: 'ai-search',
          });
        }
      }
    } catch {
      // Graceful fallback
    }
  }

  if (env.AI && env.VECTORIZE) {
    try {
      const emb = (await env.AI.run('@cf/baai/bge-m3', { text: [query] })) as {
        data?: number[][];
      };
      const vec = emb?.data?.[0];
      if (Array.isArray(vec) && vec.length > 0) {
        const vRes = await env.VECTORIZE.query(vec, { topK: 4, returnMetadata: 'all' });
        for (const m of vRes.matches ?? []) {
          const meta = m.metadata ?? {};
          const text = String(meta['text'] ?? '').trim();
          if (!text) continue;
          hits.push({
            id: m.id,
            title: String(meta['title'] ?? 'Rujukan Semantik Zodiak'),
            category: String(meta['category'] ?? 'Pencarian Semantik'),
            text,
            score: m.score,
            source: 'vectorize',
          });
        }
      }
    } catch {
      // Graceful fallback
    }
  }

  return hits;
}

export async function runBraveWebSearch(
  env: EdgeEnv,
  query: string,
): Promise<{ sources: WebSourceItem[]; contextText: string }> {
  if (!env.BRAVE_API_KEY) {
    return { sources: [], contextText: '' };
  }
  try {
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5&search_lang=id`;
    const resp = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'X-Subscription-Token': env.BRAVE_API_KEY,
      },
    });
    if (!resp.ok) return { sources: [], contextText: '' };
    const data = (await resp.json()) as {
      web?: { results?: { title?: string; url?: string; description?: string }[] };
    };
    const sources: WebSourceItem[] = (data.web?.results ?? [])
      .filter((r) => r.url && r.title)
      .slice(0, 5)
      .map((r) => ({
        title: String(r.title),
        url: String(r.url),
        snippet: r.description ? String(r.description) : undefined,
      }));
    const contextText =
      sources.length > 0
        ? '### Hasil Penelusuran Web Terkini:\n' +
          sources
            .map((s, idx) => `[Web ${idx + 1}] ${s.title} (${s.url})\n${s.snippet ?? ''}`)
            .join('\n\n')
        : '';
    return { sources, contextText };
  } catch {
    return { sources: [], contextText: '' };
  }
}

export async function executeModelCompletion(params: {
  env: EdgeEnv;
  route: SmartRouteDecision;
  messages: ProviderChatMessage[];
  useGoogleWebGrounding: boolean;
  braveSources: WebSourceItem[];
}): Promise<ModelCompletionResult> {
  const { env, route, messages, useGoogleWebGrounding, braveSources } = params;

  const callGeminiFree = async (): Promise<ModelCompletionResult> => {
    if (!env.GEMINI_API_KEY) {
      throw new Error('Penyedia AI belum dikonfigurasi pada server.');
    }
    const systemMsg = messages.find((m) => m.role === 'system')?.content ?? '';
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const body: Record<string, unknown> = {
      systemInstruction: systemMsg ? { parts: [{ text: systemMsg }] } : undefined,
      contents,
      generationConfig: { temperature: 0.45 },
    };
    if (useGoogleWebGrounding) {
      body['tools'] = [{ google_search: {} }];
    }

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    if (!resp.ok) {
      throw new Error(`Gemini API HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as {
      candidates?: {
        content?: { parts?: { text?: string }[] };
        groundingMetadata?: {
          groundingChunks?: { web?: { title?: string; uri?: string } }[];
        };
      }[];
    };
    const cand = data.candidates?.[0];
    const rawText = (cand?.content?.parts ?? []).map((p) => p.text ?? '').join('\n').trim();
    const webSources: WebSourceItem[] = [...braveSources];
    for (const chunk of cand?.groundingMetadata?.groundingChunks ?? []) {
      if (chunk.web?.uri) {
        webSources.push({
          title: chunk.web.title || chunk.web.uri,
          url: chunk.web.uri,
        });
      }
    }
    const parsed = splitThinkTags(rawText);
    return {
      reply: parsed.reply || 'Maaf, saya belum menerima respons yang memadai. Silakan ulangi pertanyaan Anda.',
      reasoningTrace: parsed.reasoningTrace,
      webSources,
      modelUsed: 'Gemini 3.5 Flash-Lite',
      providerUsed: 'gemini-free',
    };
  };

  if (route.provider === 'gemini-free' || (useGoogleWebGrounding && env.GEMINI_API_KEY)) {
    return callGeminiFree();
  }

  if (route.provider === 'workers-ai' && env.AI) {
    try {
      const meta = AI_MODEL_CATALOG.find((m) => m.id === route.modelId);
      let rawText = '';
      if (meta?.workersAiFormat === 'responses') {
        const res = (await env.AI.run(route.modelId, {
          input: messages,
          reasoning: route.reasoningEffort !== 'none' ? { effort: route.reasoningEffort } : undefined,
        })) as Record<string, unknown>;
        rawText = String(res['output_text'] ?? res['response'] ?? '');
      } else {
        const res = (await env.AI.run(route.modelId, {
          messages,
          max_tokens: 1800,
          temperature: 0.45,
        })) as Record<string, unknown>;
        rawText = String(
          res['response'] ??
            ((res['choices'] as { message?: { content?: string } }[] | undefined)?.[0]?.message?.content ?? ''),
        );
      }
      const parsed = splitThinkTags(rawText);
      if (parsed.reply) {
        return {
          reply: parsed.reply,
          reasoningTrace: parsed.reasoningTrace,
          webSources: braveSources,
          modelUsed: route.modelLabel,
          providerUsed: 'workers-ai',
        };
      }
    } catch {
      if (env.GEMINI_API_KEY) return callGeminiFree();
    }
  }

  if (route.provider === 'huggingface' && env.HF_API_TOKEN) {
    try {
      const hfModel = route.modelId.replace(/^hf:/, '');
      const resp = await fetch('https://router.huggingface.co/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.HF_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model: hfModel, messages, temperature: 0.45, max_tokens: 1600 }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const rawText = data.choices?.[0]?.message?.content ?? '';
        const parsed = splitThinkTags(rawText);
        if (parsed.reply) {
          return {
            reply: parsed.reply,
            reasoningTrace: parsed.reasoningTrace,
            webSources: braveSources,
            modelUsed: route.modelLabel,
            providerUsed: 'huggingface',
          };
        }
      }
    } catch {
      if (env.GEMINI_API_KEY) return callGeminiFree();
    }
  }

  if (route.provider === 'self-hosted' && env.UNUL_INFERENCE_URL) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (env.UNUL_INFERENCE_API_KEY) {
        headers['Authorization'] = `Bearer ${env.UNUL_INFERENCE_API_KEY}`;
      }
      const resp = await fetch(env.UNUL_INFERENCE_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: env.UNUL_INFERENCE_MODEL || 'unul-zodiac-default',
          messages,
          temperature: 0.45,
          max_tokens: 1600,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const rawText = data.choices?.[0]?.message?.content ?? '';
        const parsed = splitThinkTags(rawText);
        if (parsed.reply) {
          return {
            reply: parsed.reply,
            reasoningTrace: parsed.reasoningTrace,
            webSources: braveSources,
            modelUsed: route.modelLabel,
            providerUsed: 'self-hosted',
          };
        }
      }
    } catch {
      if (env.GEMINI_API_KEY) return callGeminiFree();
    }
  }

  return callGeminiFree();
}

export async function synthesizeVoiceTts(
  env: EdgeEnv,
  text: string,
  voice = 'id-ID-GadisNeural',
  lang = 'id-ID',
): Promise<{ audioBase64: string; mimeType: string; provider: string }> {
  const safeText = text.replace(/[<>&]/g, ' ').trim().slice(0, 2000);
  if (!safeText) throw new Error('Teks suara kosong.');

  if (env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION) {
    const ssml = `<speak version='1.0' xml:lang='${lang}'><voice name='${voice}'>${safeText}</voice></speak>`;
    const resp = await fetch(
      `https://${encodeURIComponent(env.AZURE_SPEECH_REGION)}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': env.AZURE_SPEECH_KEY,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        },
        body: ssml,
      },
    );
    if (resp.ok) {
      const buf = new Uint8Array(await resp.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      return { audioBase64: btoa(bin), mimeType: 'audio/mpeg', provider: 'azure' };
    }
  }

  if (env.GEMINI_API_KEY) {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: safeText }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
          },
        }),
      },
    );
    if (resp.ok) {
      const data = (await resp.json()) as {
        candidates?: {
          content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] };
        }[];
      };
      const inline = data.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (inline?.data) {
        return {
          audioBase64: inline.data,
          mimeType: inline.mimeType || 'audio/wav',
          provider: 'gemini-tts',
        };
      }
    }
  }

  throw new Error('Layanan TTS awan belum aktif.');
}

export async function transcribeVoiceStt(
  env: EdgeEnv,
  audioBase64: string,
  mimeType: string,
): Promise<{ text: string; provider: string }> {
  if (env.AI) {
    try {
      const bin = atob(audioBase64);
      const bytes = Array.from(bin, (ch) => ch.charCodeAt(0));
      const res = (await env.AI.run('@cf/openai/whisper-large-v3-turbo', {
        audio: bytes,
      })) as { text?: string };
      if (res?.text?.trim()) {
        return { text: res.text.trim(), provider: 'workers-ai-whisper' };
      }
    } catch {
      // Fallback to Gemini STT
    }
  }

  if (env.GEMINI_API_KEY) {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: 'Transkripsikan rekaman suara berikut secara akurat. Kembalikan hanya teks hasil transkripsi.' },
                { inlineData: { mimeType: mimeType || 'audio/webm', data: audioBase64 } },
              ],
            },
          ],
        }),
      },
    );
    if (resp.ok) {
      const data = (await resp.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(' ').trim();
      if (text) return { text, provider: 'gemini-stt' };
    }
  }

  throw new Error('Layanan pengenalan suara belum tersedia saat ini.');
}
