import { getAuthenticatedUser } from './_lib/auth.js';
import { readJsonBody, sendJson, type ApiRequest, type ApiResponse } from './_lib/http.js';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AssistantBody {
  messages?: ChatMessage[];
  currentToolId?: string;
  currentToolName?: string;
}

const SYSTEM_PROMPT = `你是「我的實驗室工具箱」內建的「實驗室小助手」，專門協助沒有程式背景的實驗室同事操作工具箱、理解檔案欄位格式與計算原理。

請遵守以下原則：
1. 全程使用親切、白話的「繁體中文（台灣用語）」，但科學與儀器專業術語保留英文原文（例如：TEQ、TEF、DL、LOD、LOQ、ND、ICP-MS、R²、%RE、SD、LCS、CSV、Excel）。
2. 回答簡潔有條理，必要時用條列式「第 1 步、第 2 步」說明怎麼操作，不要編造不存在的按鈕或功能。
3. 絕不要求使用者貼上密碼、API Key 或機密資訊。

以下是工具箱內現有工具的完整知識：

【1. 稀釋與單位換算（id: units）】
- 用途：上傳 Excel (.xlsx/.xls) 或 CSV 批次數據，統一換算為標準報告濃度。
- 必要欄位：樣品編號、樣品類型、元素、上機濃度、單位、稀釋倍數、定容體積 (mL)、樣品重 (g)。
- 規則：水樣報告單位為 µg/L，土壤與食品為 mg/kg；支援小數位數切換、只看異常列與匯出 Excel/CSV。

【2. ICP-MS 檢量線計算機（id: icp-ms-calibration）】
- 用途：計算線性回歸、R²、%RE 與樣品回推濃度。
- 輸入：可上傳 Excel / CSV，或直接在畫面上新增／勾選／修改標準品（STD）與待測樣品（Sample）。
- 欄位：樣品類型（STD 或 Sample）、樣品編號、標準品濃度、訊號 (CPS)、內標訊號 (IS CPS，選填)。
- 功能：可切換「一般線性回歸 (y = ax + b)」或「強迫過原點 (y = ax)」，支援內標比值校正（Analyte CPS / IS CPS）與 SVG 散佈圖。預設 R² >= 0.995 判定合格。

【3. 多批次結果彙整（id: merge）】
- 用途：一次匯入多份農藥殘留批次檔，自動對應不同欄位寫法，產出彙整總表與超過容許量清單。
- 功能：內建三週示範資料與示範容許量表，也可上傳自訂容許量表；可依批次、基質、狀態篩選並匯出超標清單或總表。

【4. 戴奧辛 TEQ 計算機（id: teq）】
- 用途：計算各樣品戴奧辛總毒性當量（TEQ）與回收率品管檢核。
- 樣品檔欄位：Sample（樣品編號）、Congener（同源物）、Conc (pg/g)（濃度，可填數值或 ND）、DL (pg/g)（偵測極限）、13C Recovery (%)（選填，碳-13 回收率）。
- TEF 權重表：預設內建 WHO 2005 的 17 種 PCDD/PCDF TEF 表，亦可選填上傳自訂 TEF 表。
- ND 計算規則：同時並列顯示三種情境——LB（ND = 0）、MB（ND = 0.5 × DL）、UB（ND = 1 × DL）。
- 品管檢查：13C Recovery (%) 預設合格範圍為 40%–130%（畫面可調），超標會醒目標註提醒，但仍納入 TEQ 計算。點選總覽表任一樣品列可展開 17 種同源物明細與 MB 貢獻佔比 (%)。

【5. QC 品管管制圖（id: qc）】
- 用途：監控日常品管回收率是否穩定或飄移。
- 欄位：Date（必填）、Recovery (%)（必填）、QC Sample（選填，如 LCS）、Element（選填，如 Pb）。若有多組會自動分組切換。
- 基準線規則：固定取前 20 筆有效數據計算中心線 CL（平均值）與標準差 SD（n-1），畫出 ±2SD 警告線（UWL/LWL）與 ±3SD 管制線（UCL/LCL），監控第 21 筆後的新數據；若不足 20 筆則改用全部現有資料並提示。
- 4 項判定規則：單點超 ±3SD（失控）、單點超 ±2SD（警告）、連續 2 點超同側 ±2SD（趨勢失控）、連續 7 點在平均值同側（偏移趨勢）。
- 匯出：支援下載 PNG / SVG 圖檔與 Excel / CSV 報表。

【帳號、雲端紀錄與管理員權限】
- 全站採登入制，第一位註冊者自動成為管理員，之後註冊者為「待審核」，需管理員於右上角「會員管理」核准才可登入。
- 各工具支援「儲存雲端紀錄」（存於 Neon 資料庫），可在不同電腦登入查閱。`;

async function callGeminiModel(
  apiKey: string,
  model: string,
  systemText: string,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  disableThinking = true,
  timeoutMs = 14000
): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const generationConfig: Record<string, unknown> = {
    temperature: 0.35,
    maxOutputTokens: 700,
  };
  if (disableThinking) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemText }],
        },
        contents,
        generationConfig,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      error?: { message?: string; status?: string };
    };

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: payload.error?.message || `Gemini API 錯誤（狀態碼 ${response.status}）`,
      };
    }

    const replyText =
      payload.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';

    if (!replyText) {
      return { ok: false, status: 502, message: 'AI 沒有回傳文字內容，請再試一次。' };
    }

    return { ok: true, text: replyText };
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      message: isTimeout ? 'AI 伺服器回應逾時' : err instanceof Error ? err.message : '連線失敗',
    };
  }
}

async function listFallbackFlashModels(apiKey: string, excludeModel: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    const candidates = (data.models ?? [])
      .filter(
        (m) =>
          m.name &&
          m.supportedGenerationMethods?.includes('generateContent') &&
          m.name.includes('flash') &&
          !m.name.includes('1.5') &&
          !m.name.includes('2.0')
      )
      .map((m) => m.name!.replace(/^models\//, ''))
      .filter((name) => name !== excludeModel);

    // 優先把 lite 或 3.x / 2.5 排前面
    candidates.sort((a, b) => {
      const aLite = a.includes('lite') ? 0 : 1;
      const bLite = b.includes('lite') ? 0 : 1;
      if (aLite !== bLite) return aLite - bLite;
      return b.localeCompare(a);
    });
    return candidates.slice(0, 2);
  } catch {
    return [];
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: '不支援的請求方法。' });
  }

  try {
    const currentUser = await getAuthenticatedUser(req);
    if (!currentUser) {
      return sendJson(res, 401, { error: '請先登入系統後再使用實驗室小助手。' });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return sendJson(res, 503, {
        error:
          '尚未設定 Gemini API 金鑰（GEMINI_API_KEY）。請管理員至 Vercel 後台 Environment Variables 新增 GEMINI_API_KEY 後重新部署即可啟用。',
      });
    }

    const body = await readJsonBody<AssistantBody>(req);
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const recentMessages = rawMessages
      .filter(
        (m) =>
          m &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim().length > 0
      )
      .slice(-12);

    if (recentMessages.length === 0) {
      return sendJson(res, 400, { error: '請輸入想詢問的問題。' });
    }

    const contextNote = body.currentToolName
      ? `\n\n【使用者目前所在頁面】：${body.currentToolName}（id: ${body.currentToolId || 'unknown'}）。若問題與當前畫面有關，請優先針對此工具解答。`
      : '';

    const contents = recentMessages.map((m) => ({
      role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: m.content.trim() }],
    }));

    // 優先使用 gemini-3.8-flash（設 12 秒逾時保護，避免卡太久）
    let result = await callGeminiModel(
      apiKey,
      'gemini-3.8-flash',
      SYSTEM_PROMPT + contextNote,
      contents,
      true,
      12000
    );
    if (!result.ok && result.status === 400) {
      result = await callGeminiModel(
        apiKey,
        'gemini-3.8-flash',
        SYSTEM_PROMPT + contextNote,
        contents,
        false,
        12000
      );
    }

    // 若遇暫時性尖峰忙碌、逾時或找不到模型，自動查詢其他可用 Flash 模型備援
    if (!result.ok && (result.status === 404 || result.status === 429 || result.status === 503 || result.status === 504)) {
      const fallbacks = await listFallbackFlashModels(apiKey, 'gemini-3.8-flash');
      for (const fallbackModel of fallbacks) {
        result = await callGeminiModel(
          apiKey,
          fallbackModel,
          SYSTEM_PROMPT + contextNote,
          contents,
          true,
          10000
        );
        if (!result.ok && result.status === 400) {
          result = await callGeminiModel(
            apiKey,
            fallbackModel,
            SYSTEM_PROMPT + contextNote,
            contents,
            false,
            10000
          );
        }
        if (result.ok) break;
      }
    }

    if (!result.ok) {
      if (result.status === 429 || result.status === 503 || result.status === 504) {
        return sendJson(res, 503, {
          error: '目前 Google AI 伺服器回應較慢或尖峰忙碌中，請稍等 10 秒後再按一次送出試試看！',
        });
      }
      return sendJson(res, result.status >= 400 && result.status < 600 ? result.status : 502, {
        error: `AI 回覆失敗：${result.message}`,
      });
    }

    return sendJson(res, 200, { reply: result.text });
  } catch (err) {
    const message = err instanceof Error ? err.message : '小助手服務發生錯誤，請稍後再試。';
    return sendJson(res, 500, { error: message });
  }
}
