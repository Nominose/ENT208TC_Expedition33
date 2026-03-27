"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { STOCK_DATA } from "@/lib/stocks";

/* ── i18n labels ── */
const LABELS = {
  en: {
    tagline: "HK Stock Investment Memo Generator",
    placeholder: "Enter stock code — e.g. 0700.HK",
    generate: "Generate Memo",
    analyzing: "Analyzing...",
    available:
      "Available: 0700.HK (Tencent) · 1810.HK (Xiaomi) · 3690.HK (Meituan) · 9888.HK (Baidu) · 9618.HK (JD.com)",
    notFound:
      "Stock not found. Try: 0700.HK, 1810.HK, 3690.HK, 9888.HK, 9618.HK",
    aiMemo: "AI Investment Memo",
    generating: "Generating analysis...",
    revenue: "Revenue",
    netProfit: "Net Profit",
    grossMargin: "Gross Margin",
    pe: "P/E",
    roe: "ROE",
    marketCap: "Market Cap",
    segments: "Revenue Segments",
    exportPdf: "Export PDF",
    history: "History",
    noHistory: "No analysis history yet",
    clearHistory: "Clear",
    footer:
      "ThesisEngine · Student Prototype · Data for demonstration only · Not financial advice",
  },
  zh: {
    tagline: "港股 AI 投资备忘录生成器",
    placeholder: "输入港股代码 — 例如 0700.HK",
    generate: "生成分析",
    analyzing: "分析中...",
    available:
      "支持: 0700.HK (腾讯) · 1810.HK (小米) · 3690.HK (美团) · 9888.HK (百度) · 9618.HK (京东)",
    notFound:
      "未找到该股票，试试: 0700.HK, 1810.HK, 3690.HK, 9888.HK, 9618.HK",
    aiMemo: "AI 投资备忘录",
    generating: "正在生成分析...",
    revenue: "营收",
    netProfit: "净利润",
    grossMargin: "毛利率",
    pe: "市盈率",
    roe: "ROE",
    marketCap: "市值",
    segments: "业务分部收入",
    exportPdf: "导出 PDF",
    history: "历史记录",
    noHistory: "暂无分析记录",
    clearHistory: "清除",
    footer:
      "ThesisEngine · 学生原型项目 · 数据仅供演示 · 不构成投资建议",
  },
};

/* ── Helpers ── */
function stockDisplayName(stock, lang) {
  return lang === "zh" ? stock.nameCn || stock.name : stock.name;
}

function stockDisplaySector(stock, lang) {
  if (lang === "zh") return `${stock.sectorCn} — ${stock.industryCn}`;
  return `${stock.sector} — ${stock.industry}`;
}

function segDisplayName(seg, lang) {
  return lang === "zh" ? seg.nameCn || seg.name : seg.name;
}

function formatTime(iso) {
  const d = new Date(iso);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${min}`;
}

/* ── Inline bold renderer ── */
function renderInline(text) {
  if (!text) return text;
  const parts = text.split(/(\*\*.+?\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} style={{ color: "var(--text-primary)" }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

/* ── Component ── */
export default function ThesisEngine() {
  const [input, setInput] = useState("");
  const [selectedStock, setSelectedStock] = useState(null);
  const [analysis, setAnalysis] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [lang, setLang] = useState("zh");
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [isDemo, setIsDemo] = useState(false);

  const streamRef = useRef("");
  const analysisRef = useRef(null);
  const dropdownRef = useRef(null);

  const t = LABELS[lang];

  /* Load history */
  useEffect(() => {
    try {
      const saved = localStorage.getItem("thesis-history");
      if (saved) setHistory(JSON.parse(saved));
    } catch {}
  }, []);

  /* Click-outside to close dropdown */
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  /* Save to history */
  const saveToHistory = useCallback(
    (stock, text) => {
      const entry = {
        code: stock.code,
        name: stock.name,
        nameCn: stock.nameCn,
        timestamp: new Date().toISOString(),
        analysis: text,
        lang,
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 20);
        localStorage.setItem("thesis-history", JSON.stringify(next));
        return next;
      });
    },
    [lang]
  );

  /* Match stock code from input */
  const matchStock = (val) => {
    const v = val.trim().toUpperCase();
    if (STOCK_DATA[v]) return v;
    for (const code of Object.keys(STOCK_DATA)) {
      if (
        code.startsWith(v) ||
        STOCK_DATA[code].name.toUpperCase().includes(v)
      )
        return code;
    }
    return null;
  };

  /* Filtered suggestions */
  const filteredSuggestions = Object.keys(STOCK_DATA).filter((code) => {
    if (!input.trim()) return true;
    const v = input.trim().toUpperCase();
    return (
      code.includes(v) || STOCK_DATA[code].name.toUpperCase().includes(v)
    );
  });

  /* Generate analysis via backend */
  const generateAnalysis = async (code) => {
    const stock = STOCK_DATA[code];
    if (!stock) {
      setError(t.notFound);
      return;
    }
    setSelectedStock(stock);
    setAnalysis("");
    setError("");
    setLoading(true);
    streamRef.current = "";

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, lang }),
      });

      if (!res.ok) {
        let errMsg = `HTTP ${res.status}`;
        try {
          const errBody = await res.json();
          errMsg = errBody.error || errMsg;
        } catch {}
        throw new Error(errMsg);
      }

      setIsDemo(res.headers.get("X-Demo-Mode") === "true");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === "content_block_delta" && data.delta?.text) {
                streamRef.current += data.delta.text;
                setAnalysis(streamRef.current);
              }
            } catch {}
          }
        }
      }

      saveToHistory(stock, streamRef.current);
    } catch (err) {
      setError("API error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = () => {
    const code = matchStock(input);
    if (code) {
      setShowDropdown(false);
      generateAnalysis(code);
    } else {
      setError(t.notFound);
    }
  };

  /* Export PDF */
  const handleExportPdf = async () => {
    if (!analysisRef.current || !selectedStock) return;
    const html2pdf = (await import("html2pdf.js")).default;
    html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: `${selectedStock.code}-thesis.pdf`,
        html2canvas: { scale: 2, backgroundColor: "#0a0b0f" },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      })
      .from(analysisRef.current)
      .save();
  };

  /* Load from history */
  const loadHistory = (entry) => {
    const stock = STOCK_DATA[entry.code];
    if (stock) {
      setSelectedStock(stock);
      setAnalysis(entry.analysis);
      setInput(entry.code);
      setShowHistory(false);
    }
  };

  /* Clear history */
  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem("thesis-history");
  };

  /* Markdown renderer */
  const renderMarkdown = (text) => {
    if (!text) return null;
    let section = "bull";

    return text.split("\n").map((line, i) => {
      // Headings
      if (line.startsWith("## ")) {
        const title = line.replace("## ", "");
        const lower = title.toLowerCase();
        if (
          lower.includes("bull") ||
          lower.includes("看多") ||
          lower.includes("多头")
        ) {
          section = "bull";
        } else if (
          lower.includes("bear") ||
          lower.includes("看空") ||
          lower.includes("空头")
        ) {
          section = "bear";
        } else {
          section = "neutral";
        }
        return (
          <h2 key={i} className="analysis-h2">
            {title}
          </h2>
        );
      }

      // Numbered arguments
      if (/^\d+\.\s\*\*/.test(line)) {
        const match = line.match(/^\d+\.\s\*\*(.+?)\*\*:?\s*(.*)/);
        if (match) {
          return (
            <div key={i} className={`argument ${section}`}>
              <span className="arg-title">{match[1]}</span>
              <span>{renderInline(match[2])}</span>
            </div>
          );
        }
      }

      // Bullet points
      if (line.startsWith("- ")) {
        return (
          <div key={i} className="analysis-bullet">
            {renderInline(line.slice(2))}
          </div>
        );
      }

      // Empty lines
      if (line.trim() === "") return <div key={i} style={{ height: 8 }} />;

      // Normal paragraph
      return (
        <p key={i} className="analysis-paragraph">
          {renderInline(line)}
        </p>
      );
    });
  };

  /* ── Render ── */
  return (
    <div className="root">
      <div className="container">
        {/* Header */}
        <div className="header">
          <div className="logo">
            <span className="logo-icon">&#9670;</span>
            <span className="logo-text">ThesisEngine</span>
          </div>
          <div className="tagline">{t.tagline}</div>
        </div>

        {/* Toolbar */}
        <div className="toolbar">
          <button
            className={`toolbar-btn ${lang === "zh" ? "active" : ""}`}
            onClick={() => setLang("zh")}
          >
            中文
          </button>
          <button
            className={`toolbar-btn ${lang === "en" ? "active" : ""}`}
            onClick={() => setLang("en")}
          >
            EN
          </button>
          <button
            className={`toolbar-btn ${showHistory ? "active" : ""}`}
            onClick={() => setShowHistory(!showHistory)}
          >
            {t.history}
          </button>
        </div>

        {/* History Panel */}
        {showHistory && (
          <div className="history-panel">
            <div className="history-title-row">
              <span className="history-title">{t.history}</span>
              {history.length > 0 && (
                <button className="history-clear-btn" onClick={clearHistory}>
                  {t.clearHistory}
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <div className="history-empty">{t.noHistory}</div>
            ) : (
              <div className="history-list">
                {history.map((entry, i) => (
                  <div
                    key={i}
                    className="history-item"
                    onClick={() => loadHistory(entry)}
                  >
                    <div className="history-item-left">
                      <span className="history-code">{entry.code}</span>
                      <span className="history-name">
                        {lang === "zh"
                          ? entry.nameCn || entry.name
                          : entry.name}
                      </span>
                    </div>
                    <span className="history-time">
                      {formatTime(entry.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Search */}
        <div className="search-area">
          <div className="search-row">
            <div className="search-wrapper" ref={dropdownRef}>
              <input
                className="search-input"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setShowDropdown(true);
                  setError("");
                }}
                onFocus={() => setShowDropdown(true)}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                placeholder={t.placeholder}
              />
              {showDropdown && filteredSuggestions.length > 0 && (
                <div className="dropdown">
                  {filteredSuggestions.map((code) => (
                    <div
                      key={code}
                      className="dropdown-item"
                      onMouseDown={() => {
                        setInput(code);
                        setShowDropdown(false);
                        setTimeout(() => generateAnalysis(code), 50);
                      }}
                    >
                      <span className="drop-code">{code}</span>
                      <span className="drop-name">
                        {stockDisplayName(STOCK_DATA[code], lang)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button
              className="generate-btn"
              onClick={handleSubmit}
              disabled={loading}
            >
              {loading ? t.analyzing : t.generate}
            </button>
          </div>
          {error && <div className="error-msg">{error}</div>}
          {!selectedStock && !error && (
            <div className="hint">{t.available}</div>
          )}
        </div>

        {/* Results */}
        {selectedStock && (
          <div ref={analysisRef}>
            {/* Company header */}
            <div className="company-header">
              <div>
                <div className="company-name">
                  {stockDisplayName(selectedStock, lang)}
                </div>
                <div className="company-meta">
                  {selectedStock.code} ·{" "}
                  {stockDisplaySector(selectedStock, lang)} ·{" "}
                  {lang === "zh"
                    ? selectedStock.periodCn
                    : selectedStock.period}
                </div>
              </div>
              <div className="price-block">
                <div className="price-label">{selectedStock.currency}</div>
                <div className="price-value">{selectedStock.price}</div>
              </div>
            </div>

            {/* Key metrics */}
            <div className="metrics-grid">
              <MetricCard
                label={t.revenue}
                value={selectedStock.financials.revenue.value}
                sub={selectedStock.financials.revenue.yoy + " YoY"}
              />
              <MetricCard
                label={t.netProfit}
                value={selectedStock.financials.netProfit.value}
                sub={selectedStock.financials.netProfit.yoy + " YoY"}
              />
              <MetricCard
                label={t.grossMargin}
                value={selectedStock.financials.grossMargin}
              />
              <MetricCard
                label={t.pe}
                value={selectedStock.financials.pe}
                sub={"Fwd " + selectedStock.financials.forwardPe}
              />
              <MetricCard
                label={t.roe}
                value={selectedStock.financials.roe}
              />
              <MetricCard
                label={t.marketCap}
                value={selectedStock.marketCap}
              />
            </div>

            {/* Segments */}
            <div className="segments-section">
              <div className="segments-title">{t.segments}</div>
              <div className="segments-grid">
                {selectedStock.segments.map((seg, i) => (
                  <div key={i} className="segment-card">
                    <div className="seg-name">
                      {segDisplayName(seg, lang)}
                    </div>
                    <div className="seg-revenue">{seg.revenue}</div>
                    <div className="seg-growth">{seg.growth}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* AI Analysis */}
            <div className="analysis-section">
              <div className="analysis-toolbar">
                <div className="analysis-header">
                  <span className="ai-icon">&#9671;</span> {t.aiMemo}
                  {isDemo && <span className="demo-badge">DEMO</span>}
                </div>
                {analysis && !loading && (
                  <button className="export-btn" onClick={handleExportPdf}>
                    {t.exportPdf}
                  </button>
                )}
              </div>

              {loading && !analysis && (
                <div className="loading-dots">
                  <span className="dot">&#9679;</span>
                  <span className="dot">&#9679;</span>
                  <span className="dot">&#9679;</span>
                  <span className="loading-text">{t.generating}</span>
                </div>
              )}

              <div className="analysis-body">{renderMarkdown(analysis)}</div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="footer">{t.footer}</div>
      </div>
    </div>
  );
}

/* ── Sub-components ── */
function MetricCard({ label, value, sub }) {
  return (
    <div className="metric-card">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      {sub && <div className="metric-sub">{sub}</div>}
    </div>
  );
}
