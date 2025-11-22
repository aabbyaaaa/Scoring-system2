import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { GoogleGenAI, Type, Schema } from "@google/genai";
import { 
  Search, 
  Cpu, 
  Globe, 
  MessageCircleQuestion, 
  Database, 
  CheckCircle2, 
  AlertCircle, 
  BarChart3, 
  ChevronRight,
  Loader2,
  PenTool,
  Info,
  X,
  BookOpen
} from "lucide-react";

// --- Types ---

interface EvaluationSection {
  score: number;
  summary: string;
  strengths: string[];
  improvements: string[];
}

interface EvaluationResult {
  overallScore: number;
  overallComment: string;
  seo: EvaluationSection;
  aio: EvaluationSection;
  geo: EvaluationSection;
  aeo: EvaluationSection;
  llm: EvaluationSection;
}

// --- Configuration ---

// Structured Criteria Definition - Expanded based on user benchmark file requirements
const CRITERIA_DEFINITIONS = {
  seo: {
    title: "SEO (Search Engine Optimization)",
    desc: "針對 Google 傳統搜尋排序演算法的優化",
    items: [
      "關鍵字策略：主關鍵字與長尾關鍵字 (LSI) 在 H1、H2 及首段的佈局密度與自然度。",
      "內容結構性：HTML 標籤 (H1-H6) 層級是否清晰，段落是否簡短易讀 (Skimmable)。",
      "使用者體驗 (UX) 訊號：內容長度是否滿足搜尋意圖，是否有效降低跳出率。",
      "連結佈局：內文是否包含具有導航價值的內部連結，或引用權威外部來源。",
      "E-E-A-T 原則：是否展現經驗 (Experience)、專業 (Expertise)、權威 (Authoritativeness) 與信任 (Trust)。"
    ]
  },
  aio: {
    title: "AIO (AI Overviews / SGE)",
    desc: "針對 Google AI 摘要 (Snapshot) 的優化",
    items: [
      "BLUF (Bottom Line Up Front)：是否在段落開頭直接提供核心答案 (Answer First)，方便 AI 擷取。",
      "結構化片段友好度：是否大量使用定義句型 ('X是...')、清單 (Lists) 或表格 (Tables)。",
      "客觀中立性：語氣是否去除行銷用語，保持百科全書式的客觀中立感。",
      "主題覆蓋完整性：是否完整涵蓋該主題的相關子題 (Topic Cluster) 以觸發概覽。",
      "精簡性 (Conciseness)：資訊密度是否夠高，去除無意義的填充文字。"
    ]
  },
  geo: {
    title: "GEO (Generative Engine Optimization)",
    desc: "針對 Perplexity, ChatGPT Search 等引用式搜尋的優化",
    items: [
      "高權威引用 (Citations)：是否包含具體數據、研究論文、專家名言等可被驗證的來源。",
      "實體關聯度 (Entity Density)：具體名詞 (人/事/時/地/物) 的密度與語意關聯性。",
      "獨家觀點 (Uniqueness)：是否提供訓練數據中缺乏的新穎見解、第一手經驗或數據。",
      "引用友善度：句型結構是否方便被引用為註腳 (Footnote Friendly)。",
      "語意完整性：每個段落是否能獨立作為一段完整的引文，不依賴過多上下文。"
    ]
  },
  aeo: {
    title: "AEO (Answer Engine Optimization)",
    desc: "針對語音助理 (Siri/Alexa) 與對話式搜索的優化",
    items: [
      "對話式問答格式：是否包含 '什麼是...'、'如何...' 等自然語言問句 (NLP Queries)。",
      "口語化流暢度：文案是否適合 TTS (文字轉語音) 朗讀，避免過長從句與艱澀詞彙。",
      "極簡答案片段 (Featured Snippet)：是否包含 30 字以內的精準回答摘要。",
      "解決方案導向 (How-to)：是否直接提供具體步驟 (Step-by-step) 而非背景論述。",
      "功能性意圖滿足：是否直接滿足 '導航'、'操作'、'購買' 等即時性需求。"
    ]
  },
  llm: {
    title: "LLM Inclusion (模型收錄標準)",
    desc: "針對成為優質訓練語料 (High-quality Corpus) 的標準",
    items: [
      "邏輯推演鏈 (Chain of Thought)：論點之間是否有清晰的因果關係與嚴謹的推導過程。",
      "事實準確性 (Factuality)：資訊是否正確無誤，減少 AI 產生幻覺 (Hallucination) 的風險。",
      "語義清晰度：避免歧義句，使用標準且精確的詞彙，利於模型理解。",
      "知識深度：內容是否超越一般常識，提供深度知識圖譜 (Knowledge Graph) 節點。",
      "格式標準化：標點符號、段落格式是否標準，利於 Tokenization 處理。"
    ]
  }
};

// Generate Prompt String from Structured Data
const generateBenchmarkPrompt = () => {
  return Object.entries(CRITERIA_DEFINITIONS).map(([key, data], index) => {
    return `${index + 1}. **${data.title}**:\n${data.items.map(item => `   - ${item}`).join('\n')}`;
  }).join('\n\n');
};

const BENCHMARK_CRITERIA_PROMPT = generateBenchmarkPrompt();

const ResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overallScore: { type: Type.NUMBER, description: "Overall score out of 100" },
    overallComment: { type: Type.STRING, description: "Brief overall summary analysis in Traditional Chinese" },
    seo: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.NUMBER },
        summary: { type: Type.STRING },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["score", "summary", "strengths", "improvements"]
    },
    aio: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.NUMBER },
        summary: { type: Type.STRING },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["score", "summary", "strengths", "improvements"]
    },
    geo: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.NUMBER },
        summary: { type: Type.STRING },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["score", "summary", "strengths", "improvements"]
    },
    aeo: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.NUMBER },
        summary: { type: Type.STRING },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["score", "summary", "strengths", "improvements"]
    },
    llm: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.NUMBER },
        summary: { type: Type.STRING },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["score", "summary", "strengths", "improvements"]
    },
  },
  required: ["overallScore", "overallComment", "seo", "aio", "geo", "aeo", "llm"],
};

// --- Components ---

const ProgressBar = ({ score, colorClass }: { score: number, colorClass: string }) => (
  <div className="w-full bg-gray-200 rounded-full h-2.5 dark:bg-gray-700 mt-2">
    <div className={`h-2.5 rounded-full ${colorClass}`} style={{ width: `${score}%` }}></div>
  </div>
);

const ScoreCard = ({ title, data, icon: Icon, active, onClick, color }: any) => {
  const getColorClass = (score: number) => {
    if (score >= 80) return "bg-green-500";
    if (score >= 60) return "bg-yellow-500";
    return "bg-red-500";
  };

  return (
    <div 
      onClick={onClick}
      className={`cursor-pointer p-4 rounded-xl border transition-all duration-200 ${
        active 
          ? `border-${color}-500 bg-${color}-50 shadow-md ring-1 ring-${color}-500` 
          : "border-gray-200 hover:border-gray-300 hover:bg-gray-50 bg-white"
      }`}
    >
      <div className="flex justify-between items-center mb-2">
        <div className="flex items-center gap-2">
          <div className={`p-2 rounded-lg bg-${color}-100 text-${color}-700`}>
            <Icon size={20} />
          </div>
          <span className="font-semibold text-gray-700">{title}</span>
        </div>
        <span className={`text-lg font-bold ${
            data.score >= 80 ? "text-green-600" : data.score >= 60 ? "text-yellow-600" : "text-red-600"
          }`}>
          {data.score}
        </span>
      </div>
      <ProgressBar score={data.score} colorClass={getColorClass(data.score)} />
      <p className="text-xs text-gray-500 mt-2 line-clamp-1">{data.summary}</p>
    </div>
  );
};

const DetailView = ({ title, data, icon: Icon, color }: any) => {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 animate-fade-in h-full">
      <div className="flex items-center gap-3 mb-6 border-b border-gray-100 pb-4">
        <div className={`p-3 rounded-xl bg-${color}-100 text-${color}-700`}>
          <Icon size={28} />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-gray-800">{title}</h2>
          <p className="text-sm text-gray-500">深度優化評估報告</p>
        </div>
        <div className="ml-auto text-right">
           <div className={`text-4xl font-bold ${
            data.score >= 80 ? "text-green-600" : data.score >= 60 ? "text-yellow-600" : "text-red-600"
          }`}>
            {data.score}<span className="text-lg text-gray-400">/100</span>
          </div>
        </div>
      </div>

      <div className="mb-8">
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">AI 綜合分析</h3>
        <p className="text-gray-700 leading-relaxed text-lg">{data.summary}</p>
      </div>

      <div className="grid gap-6">
        <div className="bg-green-50/50 rounded-xl p-6 border border-green-100">
          <h3 className="flex items-center gap-2 text-green-800 font-bold mb-4 text-lg">
            <CheckCircle2 size={20} />
            表現優異 (Strengths)
          </h3>
          <ul className="space-y-3">
            {data.strengths.map((item: string, idx: number) => (
              <li key={idx} className="flex items-start gap-3 text-green-900">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-green-600 flex-shrink-0"></span>
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-amber-50/50 rounded-xl p-6 border border-amber-100">
          <h3 className="flex items-center gap-2 text-amber-800 font-bold mb-4 text-lg">
            <AlertCircle size={20} />
            建議優化項目 (Improvements)
          </h3>
          <ul className="space-y-3">
            {data.improvements.map((item: string, idx: number) => (
              <li key={idx} className="flex items-start gap-3 text-amber-900">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-600 flex-shrink-0"></span>
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

const CriteriaModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto flex flex-col">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center sticky top-0 bg-white z-10">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-100 p-2 rounded-lg text-indigo-600">
              <BookOpen size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">評分標準說明</h2>
              <p className="text-sm text-gray-500">依據業界標準定義的詳細評估準則</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500">
            <X size={24} />
          </button>
        </div>
        
        <div className="p-8 space-y-10">
          {Object.entries(CRITERIA_DEFINITIONS).map(([key, data]) => (
            <div key={key} className="space-y-4">
              <div className="flex items-center gap-3 border-b border-gray-100 pb-2">
                <h3 className="text-lg font-bold text-gray-800">{data.title}</h3>
                <span className="px-3 py-1 bg-gray-100 text-gray-600 text-xs rounded-full font-medium">
                  {key.toUpperCase()}
                </span>
              </div>
              <p className="text-gray-500 text-sm">{data.desc}</p>
              <div className="grid md:grid-cols-2 gap-4">
                {data.items.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-3 text-gray-700 bg-gray-50 p-4 rounded-xl text-sm border border-gray-100 hover:border-indigo-100 hover:bg-indigo-50/30 transition-colors">
                    <span className="font-mono text-indigo-500 font-bold mt-0.5 text-lg">0{idx + 1}</span>
                    <span className="leading-relaxed">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        
        <div className="p-6 border-t border-gray-100 bg-gray-50 rounded-b-2xl sticky bottom-0">
          <button onClick={onClose} className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200">
            了解，關閉視窗
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Main App ---

const App = () => {
  const [apiKey, setApiKey] = useState(process.env.API_KEY || "");
  const [articleTitle, setArticleTitle] = useState("");
  const [articleContent, setArticleContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [activeTab, setActiveTab] = useState<"seo" | "aio" | "geo" | "aeo" | "llm">("seo");
  const [showCriteria, setShowCriteria] = useState(false);

  // Handle API Key Check
  useEffect(() => {
    if (!process.env.API_KEY) {
        console.error("API Key is missing in environment.");
    }
  }, []);

  const handleAnalyze = async () => {
    if (!articleContent.trim()) return;
    setLoading(true);
    setResult(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const prompt = `
      你是一位世界級的內容策略專家，專精於分析文章是否符合當前最先進的搜尋引擎與 AI 模型收錄標準。
      你的任務是根據以下【嚴格的評估基準】，對使用者的文章進行深度、系統性的評分與分析。
      
      文章標題：${articleTitle}
      文章內容：
      ${articleContent}

      【評估基準 (請逐項核對)】：
      ${BENCHMARK_CRITERIA_PROMPT}

      請回傳繁體中文 (Traditional Chinese) 的分析結果。
      請務必嚴格執行評分，若文章未達到某項標準（例如未包含結構化數據、缺乏權威引用），請誠實扣分並在「改進建議」中明確指出。
      分析語氣需專業、客觀且具建設性。
      
      請按照 JSON 格式回傳。
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-pro-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: ResponseSchema,
        },
      });

      if (response.text) {
        const data = JSON.parse(response.text) as EvaluationResult;
        setResult(data);
      }
    } catch (error) {
      console.error("Analysis failed:", error);
      alert("分析過程中發生錯誤，請稍後再試。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-gray-900 pb-20 font-sans">
      <CriteriaModal isOpen={showCriteria} onClose={() => setShowCriteria(false)} />

      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50 backdrop-blur-md bg-white/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-2.5 rounded-xl text-white shadow-lg shadow-indigo-200">
              <BarChart3 size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900 tracking-tight leading-none">
                內容評估系統 <span className="text-indigo-600">Pro</span>
              </h1>
              <p className="text-[10px] text-gray-400 font-medium tracking-wider uppercase mt-0.5">SEO • AIO • GEO • AEO • LLM</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setShowCriteria(true)}
              className="px-4 py-2 text-sm text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-full transition-colors font-semibold flex items-center gap-2"
            >
              <BookOpen size={16} />
              查看評分標準細則
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        
        {/* Input Section */}
        {!result && !loading && (
          <div className="max-w-5xl mx-auto animate-fade-in">
            <div className="text-center mb-10">
              <h2 className="text-3xl font-bold text-gray-900 mb-3">全方位文章健檢</h2>
              <p className="text-gray-600 text-lg max-w-2xl mx-auto">
                系統將依照您指定的 5 大維度標準，深入分析文章在搜尋引擎、AI 概覽與語音助理中的競爭力。
              </p>
            </div>

            <div className="bg-white rounded-2xl shadow-xl shadow-indigo-100/50 border border-indigo-50 p-8 md:p-10">
              <div className="space-y-8">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">文章標題</label>
                  <input
                    type="text"
                    className="w-full px-5 py-4 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none text-lg font-medium"
                    placeholder="請輸入文章主標題..."
                    value={articleTitle}
                    onChange={(e) => setArticleTitle(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">文章內容</label>
                  <textarea
                    className="w-full px-5 py-4 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all h-80 outline-none resize-none text-base leading-relaxed"
                    placeholder="請在此貼上完整的繁體中文文章內容，包含標題、段落與任何格式..."
                    value={articleContent}
                    onChange={(e) => setArticleContent(e.target.value)}
                  ></textarea>
                  <div className="text-right mt-2 text-xs text-gray-400">
                    {articleContent.length > 0 ? `已輸入 ${articleContent.length} 字` : "建議輸入完整文章以獲得準確分析"}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 pt-4">
                  <button
                    onClick={() => setShowCriteria(true)}
                    className="flex-1 py-4 rounded-xl font-bold text-lg border border-gray-200 hover:bg-gray-50 text-gray-600 transition-all flex items-center justify-center gap-2"
                  >
                    <Info size={20} />
                    檢視評分基準
                  </button>
                  <button
                    onClick={handleAnalyze}
                    disabled={!articleContent.trim()}
                    className={`flex-[2] py-4 rounded-xl font-bold text-lg shadow-xl transition-all flex items-center justify-center gap-2 relative overflow-hidden group
                      ${articleContent.trim() 
                        ? "bg-indigo-600 hover:bg-indigo-700 text-white hover:shadow-indigo-300 hover:-translate-y-1" 
                        : "bg-gray-100 text-gray-400 cursor-not-allowed"}`}
                  >
                    <span className="relative z-10 flex items-center gap-2">
                      <Cpu size={20} />
                      開始深度分析
                    </span>
                    {articleContent.trim() && (
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center h-[60vh] animate-fade-in">
            <div className="relative w-24 h-24">
              <div className="absolute inset-0 border-4 border-gray-200 rounded-full"></div>
              <div className="absolute inset-0 border-4 border-indigo-600 rounded-full border-t-transparent animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <Cpu className="text-indigo-600 animate-pulse" size={32} />
              </div>
            </div>
            <h3 className="mt-8 text-2xl font-bold text-gray-900">正在進行深度運算...</h3>
            <div className="flex flex-col items-center gap-2 mt-3 text-gray-500">
              <p className="flex items-center gap-2"><Search size={14} /> 分析 SEO 關鍵字佈局與結構</p>
              <p className="flex items-center gap-2"><Globe size={14} /> 檢查 GEO 實體關聯性與引用來源</p>
              <p className="flex items-center gap-2"><MessageCircleQuestion size={14} /> 評估 AEO 語音回答適配性</p>
            </div>
          </div>
        )}

        {/* Results Dashboard */}
        {result && (
          <div className="animate-fade-in pb-20">
            {/* Summary Header */}
            <div className="bg-white rounded-3xl shadow-xl shadow-gray-200/50 border border-white p-8 mb-8 flex flex-col md:flex-row items-center gap-10 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-50 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
              
              <div className="relative w-40 h-40 flex-shrink-0">
                 <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                    <path
                      className="text-gray-100"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                    />
                    <path
                      className={`${result.overallScore >= 80 ? 'text-green-500' : result.overallScore >= 60 ? 'text-yellow-500' : 'text-red-500'} transition-all duration-1000 ease-out`}
                      strokeDasharray={`${result.overallScore}, 100`}
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      style={{ strokeLinecap: 'round' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-4xl font-extrabold text-gray-800">{result.overallScore}</span>
                    <span className="text-sm text-gray-400 font-medium uppercase tracking-wide">總分</span>
                  </div>
              </div>
              
              <div className="flex-1 z-10">
                <h2 className="text-3xl font-bold text-gray-900 mb-4">評估總結報告</h2>
                <p className="text-gray-600 leading-relaxed text-lg">{result.overallComment}</p>
              </div>
              
              <div className="flex flex-col gap-3 z-10 min-w-[180px]">
                <button 
                  onClick={() => { setResult(null); setArticleContent(""); setArticleTitle(""); }}
                  className="px-6 py-3 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl font-bold transition-colors flex items-center justify-center gap-2 shadow-sm"
                >
                  <PenTool size={18} />
                  評估新文章
                </button>
                <button 
                  onClick={() => setShowCriteria(true)}
                  className="px-6 py-3 text-indigo-600 hover:bg-indigo-50 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                >
                  <Info size={16} />
                  檢視評分標準
                </button>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-8">
              {/* Sidebar Navigation */}
              <div className="lg:col-span-4 space-y-4">
                <ScoreCard 
                  title="SEO 搜尋引擎優化" 
                  data={result.seo} 
                  icon={Search} 
                  color="blue"
                  active={activeTab === "seo"} 
                  onClick={() => setActiveTab("seo")}
                />
                <ScoreCard 
                  title="AIO AI 概覽優化" 
                  data={result.aio} 
                  icon={Cpu} 
                  color="purple"
                  active={activeTab === "aio"} 
                  onClick={() => setActiveTab("aio")}
                />
                <ScoreCard 
                  title="GEO 生成式引擎" 
                  data={result.geo} 
                  icon={Globe} 
                  color="indigo"
                  active={activeTab === "geo"} 
                  onClick={() => setActiveTab("geo")}
                />
                <ScoreCard 
                  title="AEO 答案引擎" 
                  data={result.aeo} 
                  icon={MessageCircleQuestion} 
                  color="pink"
                  active={activeTab === "aeo"} 
                  onClick={() => setActiveTab("aeo")}
                />
                <ScoreCard 
                  title="LLM 收錄標準" 
                  data={result.llm} 
                  icon={Database} 
                  color="emerald"
                  active={activeTab === "llm"} 
                  onClick={() => setActiveTab("llm")}
                />
              </div>

              {/* Main Detail View */}
              <div className="lg:col-span-8">
                {activeTab === "seo" && <DetailView title="SEO 搜尋引擎優化" data={result.seo} icon={Search} color="blue" />}
                {activeTab === "aio" && <DetailView title="AIO (AI Overviews) 優化" data={result.aio} icon={Cpu} color="purple" />}
                {activeTab === "geo" && <DetailView title="GEO 生成式引擎優化" data={result.geo} icon={Globe} color="indigo" />}
                {activeTab === "aeo" && <DetailView title="AEO 答案引擎優化" data={result.aeo} icon={MessageCircleQuestion} color="pink" />}
                {activeTab === "llm" && <DetailView title="LLM 資料庫收錄標準" data={result.llm} icon={Database} color="emerald" />}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

const root = createRoot(document.getElementById("root")!);
root.render(<App />);