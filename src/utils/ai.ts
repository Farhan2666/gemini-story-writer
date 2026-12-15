export interface AIMessage {
  role: 'user' | 'model'; // 'model' dipetakan ke 'assistant' di OpenRouter
  text: string;
}

export interface AISettings {
  provider: 'gemini' | 'openai' | 'deepseek' | 'groq' | 'openrouter';
  apiKey: string;
  model: string;
}

// BYOK: never embed a shared secret in the public Vite bundle.
const FALLBACK_GEMINI_KEY = '';
export interface AIRequestOptions {signal?:AbortSignal;maxOutputTokens?:number;settings?:AISettings}
async function fetchAI(url: string, init: RequestInit, signal?:AbortSignal) {
  const controller = new AbortController();
  const abort=()=>controller.abort();
  if(signal?.aborted)throw new DOMException('Proses AI dibatalkan.','AbortError');
  signal?.addEventListener('abort',abort,{once:true});
  const timer = setTimeout(abort, 120000);
  try {
    const response=await fetch(url,{...init,signal:controller.signal});
    // Keep timeout/cancellation active until the full response body is received.
    return new Response(await response.arrayBuffer(),{status:response.status,statusText:response.statusText,headers:response.headers});
  }
  catch (error) { if(signal?.aborted)throw new DOMException('Proses AI dibatalkan.','AbortError');if(controller.signal.aborted)throw new Error('Permintaan AI terlalu lama. Coba kembali.');throw error; }
  finally { clearTimeout(timer);signal?.removeEventListener('abort',abort); }
}
function assertComplete(reason:unknown,provider:string) {
  if(reason==='MAX_TOKENS'||reason==='length')throw new Error('Jawaban AI terpotong oleh batas token. Pilih model dengan output lebih panjang atau pendekkan target bab.');
  if(reason && reason!=='STOP'&&reason!=='stop')throw new Error('Jawaban '+provider+' tidak selesai secara normal ('+String(reason)+'). Hasil tidak diterapkan.');
}

// Pengaturan BYOK lokal; sesi sementara diutamakan jika pengguna memilih mode sesi.
export function getAISettings(): AISettings {
  const provider = (localStorage.getItem('fictify-api-provider') as 'gemini' | 'openai' | 'deepseek' | 'groq' | 'openrouter') || 'gemini';
  const apiKey = sessionStorage.getItem('fictify-api-key') || localStorage.getItem('fictify-api-key') || FALLBACK_GEMINI_KEY;
  
  let defaultModel = 'gemini-2.5-flash';
  if (provider === 'openai') defaultModel = 'gpt-4o-mini';
  else if (provider === 'deepseek') defaultModel = 'deepseek-chat';
  else if (provider === 'groq') defaultModel = 'llama-3.3-70b-versatile';
  else if (provider === 'openrouter') defaultModel = 'google/gemini-2.5-flash';

  const model = localStorage.getItem('fictify-api-model') || defaultModel;
  
  return { provider, apiKey, model };
}

// Mengembalikan endpoint URL berdasarkan provider
function getProviderEndpoint(provider: string): string {
  switch (provider) {
    case 'openai':
      return 'https://api.openai.com/v1/chat/completions';
    case 'deepseek':
      return 'https://api.deepseek.com/v1/chat/completions';
    case 'groq':
      return 'https://api.groq.com/openai/v1/chat/completions';
    case 'openrouter':
      return 'https://openrouter.ai/api/v1/chat/completions';
    default:
      return '';
  }
}

// Uji koneksi kunci API ke provider terpilih
export async function testAIConnection(
  provider: 'gemini' | 'openai' | 'deepseek' | 'groq' | 'openrouter',
  apiKey: string,
  model: string
): Promise<boolean> {
  if (!apiKey.trim()) {
    throw new Error('Kunci API tidak boleh kosong.');
  }

  try {
    if (provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const response = await fetchAI(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Halo, katakan "ok" jika terkoneksi.' }] }]
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error?.message || `HTTP error ${response.status}`);
      }

      const data = await response.json();
      return !!data.candidates?.[0]?.content?.parts?.[0]?.text;
    } else {
      // OpenAI-compatible providers
      const endpoint = getProviderEndpoint(provider);
      const headers: HeadersInit = {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      };

      if (provider === 'openrouter') {
        headers['HTTP-Referer'] = 'https://fictify.com';
        headers['X-Title'] = 'Fictify';
      }

      const response = await fetchAI(endpoint, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          model: model,
          messages: [{ role: 'user', content: 'Halo, katakan "ok" jika terkoneksi.' }],
          max_tokens: 10
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error?.message || `HTTP error ${response.status}`);
      }

      const data = await response.json();
      return !!data.choices?.[0]?.message?.content;
    }
  } catch (error: any) {
    console.error('AI Connection Test failed:', error);
    throw new Error(error.message || 'Gagal terhubung ke server.');
  }
}

function findMatchingClose(text: string, openIdx: number, open: string, close: string): number {
  if (openIdx < 0) return -1;
  let depth = 0;
  let inString = false;
  let stringChar = '';
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') { i++; continue; }
      if (ch === stringChar) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inString = true; stringChar = ch; continue; }
    if (ch === open) { depth++; continue; }
    if (ch === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// Pembersih teks JSON dari basa-basi AI
export function sanitizeJSONResponse(text: string): string {
  let clean = text.trim();

  // Hapus blok markdown json
  clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

  // Cari bracket pertama — buang semua teks sebelum bracket
  const firstCurly = clean.indexOf('{');
  const firstSquare = clean.indexOf('[');

  if (firstCurly === -1 && firstSquare === -1) {
    throw new Error('AI tidak mengembalikan JSON yang valid. Respon: ' + text.slice(0, 200));
  }

  if (firstSquare !== -1 && (firstCurly === -1 || firstSquare < firstCurly)) {
    clean = clean.slice(firstSquare);
    const closeIdx = findMatchingClose(clean, 0, '[', ']');
    if (closeIdx !== -1) clean = clean.slice(0, closeIdx + 1);
  } else {
    clean = clean.slice(firstCurly);
    const closeIdx = findMatchingClose(clean, 0, '{', '}');
    if (closeIdx !== -1) clean = clean.slice(0, closeIdx + 1);
  }

  return clean.trim();
}

// Panggilan utama untuk menghasilkan konten AI
export async function generateAIContent(
  messages: AIMessage[],
  temperature: number = 0.7,
  systemInstruction?: string,
  jsonMode: boolean = false,
  options:AIRequestOptions={}
): Promise<string> {
  const { provider, apiKey, model } = options.settings||getAISettings();
  options.signal?.throwIfAborted();

  if (!apiKey.trim()) {
    throw new Error('Kunci API belum diatur! Silakan buka menu Pengaturan API di pojok kiri bawah sidebar.');
  }

  try {
    if (provider === 'gemini') {
      const cleanModel = model.includes('/') ? model.split('/').pop() : model;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent`;
      
      const payloadContents = messages.map(msg => ({
        role: msg.role === 'model' ? 'model' : 'user',
        parts: [{ text: msg.text }]
      }));

      const body: Record<string, any> = {
        contents: payloadContents,
        generationConfig: { temperature, ...(options.maxOutputTokens?{maxOutputTokens:options.maxOutputTokens}:{}) }
      };

      if (jsonMode) {
        body.generationConfig.response_mime_type = 'application/json';
      }

      if (systemInstruction) {
        body.systemInstruction = {
          parts: [{ text: systemInstruction }]
        };
      }

      const response = await fetchAI(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body)
      },options.signal);

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error?.message || `HTTP error ${response.status}`);
      }

      const data = await response.json();
      assertComplete(data.candidates?.[0]?.finishReason,provider);
      const reply = data.candidates?.[0]?.content?.parts?.map((p: {text?: string; thought?: boolean}) => p.thought ? '' : p.text || '').join('');
      if (!reply) throw new Error('API Gemini tidak mengembalikan konten teks.');

      if (jsonMode) {
        // Gemini JSON mode tetap return string JSON — kita sanitize
        return sanitizeJSONResponse(reply);
      }
      return reply;
    } else {
      const endpoint = getProviderEndpoint(provider);
      const headers: HeadersInit = {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      };

      if (provider === 'openrouter') {
        headers['HTTP-Referer'] = 'https://fictify.com';
        headers['X-Title'] = 'Fictify';
      }
      
      const payloadMessages: { role: string; content: string }[] = [];

      if (systemInstruction) {
        payloadMessages.push({ role: 'system', content: systemInstruction });
      }

      payloadMessages.push(...messages.map(msg => ({
        role: msg.role === 'model' ? 'assistant' : 'user',
        content: msg.text
      })));

      const requestBody: Record<string, any> = {
        model: model,
        messages: payloadMessages,
        temperature,
        max_tokens: options.maxOutputTokens ?? 4096
      };

      if (jsonMode && (provider === 'openai' || provider === 'deepseek' || provider === 'groq')) {
        requestBody.response_format = { type: 'json_object' };
      }

      const send=()=>fetchAI(endpoint,{
        method:'POST',headers,body:JSON.stringify(requestBody)
      },options.signal);
      let response=await send();
      if(provider==='openrouter'&&response.status===402){
        const info=await response.clone().json().catch(()=>({}));
        const message=String(info.error?.message||'');
        // Only retry an explicit affordable-token error, not a depleted balance or unrelated payment error.
        const match=/can only afford\s+([\d,]+)\s*(?:tokens?)?/i.exec(message);
        const affordable=match?Number(match[1].replace(/,/g,'')):0;
        const smaller=Math.min(Number(requestBody.max_tokens)-1,Math.floor(affordable*0.90));
        if(Number.isFinite(smaller)&&smaller>=256&&smaller<requestBody.max_tokens){
          options.signal?.throwIfAborted();
          requestBody.max_tokens=smaller;
          response=await send();
        }
      }
      if(!response.ok){
        const errData=await response.json().catch(()=>({}));
        if(response.status===402&&provider==='openrouter')throw new Error('Kredit OpenRouter tidak cukup untuk permintaan ini. Kurangi jumlah bab atau panjang tulisan, atau pilih model lain. Naskah tidak diubah.');
        throw new Error(errData.error?.message||'HTTP error '+response.status);
      }

      const data = await response.json();
      assertComplete(data.choices?.[0]?.finish_reason,provider);
      const reply = data.choices?.[0]?.message?.content;
      if (!reply) throw new Error('API tidak mengembalikan konten teks.');

      if (jsonMode) {
        return sanitizeJSONResponse(reply);
      }
      return reply;
    }
  } catch (error: any) {
    if(options.signal?.aborted)throw new DOMException('Proses AI dibatalkan.','AbortError');
    console.error('AI Generation error:', error);
    throw new Error(error.message || 'Terjadi kegagalan komunikasi dengan asisten AI.');
  }
}
