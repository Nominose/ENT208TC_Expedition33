import { STOCK_DATA } from "@/lib/stocks";
import { DEMO_ANALYSIS } from "@/lib/demo-analysis";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { code, lang = "en" } = body;
  const stock = STOCK_DATA[code];

  if (!stock) {
    return Response.json({ error: "Stock not found" }, { status: 404 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;

  /* ── Demo mode: no API key → simulate streaming with pre-written analysis ── */
  if (!apiKey || apiKey === "your-api-key-here") {
    const demoText =
      DEMO_ANALYSIS[code]?.[lang] || DEMO_ANALYSIS[code]?.zh || "";

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const chunkSize = 8;
        for (let i = 0; i < demoText.length; i += chunkSize) {
          const text = demoText.slice(i, i + chunkSize);
          const event = `data: ${JSON.stringify({
            type: "content_block_delta",
            delta: { type: "text_delta", text },
          })}\n\n`;
          controller.enqueue(encoder.encode(event));
          await new Promise((r) => setTimeout(r, 15));
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Demo-Mode": "true",
      },
    });
  }

  /* ── Live mode: call Anthropic API ── */
  const langInstruction =
    lang === "zh"
      ? "请使用简体中文回答。使用中文金融术语。所有标题和内容都用中文，但保留英文财务数据原样。"
      : "Respond in English.";

  const formatInstruction =
    lang === "zh"
      ? `FORMAT YOUR RESPONSE EXACTLY AS:

## 看多论据

1. **[标题]**: [2-3句论据，引用具体数据]
2. **[标题]**: [2-3句论据]
3. **[标题]**: [2-3句论据]
4. **[标题]**: [2-3句论据]

## 看空论据

1. **[标题]**: [2-3句论据，引用具体数据]
2. **[标题]**: [2-3句论据]
3. **[标题]**: [2-3句论据]
4. **[标题]**: [2-3句论据]

## 核心风险

一段话：最需要关注的单一风险，以及什么情况下需要重新评估。

## 综合判断

一段话：整体评估。当前更偏多还是偏空？什么会改变你的看法？`
      : `FORMAT YOUR RESPONSE EXACTLY AS:

## BULL CASE

1. **[Title]**: [2-3 sentence argument with specific numbers from the data]
2. **[Title]**: [2-3 sentence argument]
3. **[Title]**: [2-3 sentence argument]
4. **[Title]**: [2-3 sentence argument]

## BEAR CASE

1. **[Title]**: [2-3 sentence argument with specific numbers]
2. **[Title]**: [2-3 sentence argument]
3. **[Title]**: [2-3 sentence argument]
4. **[Title]**: [2-3 sentence argument]

## KEY RISK

One paragraph: the single biggest risk to watch and what would trigger a reassessment.

## VERDICT

One paragraph: overall assessment. Is this stock more interesting as a bull or bear case right now? What would change your mind?`;

  const prompt = `You are a senior equity research analyst. ${langInstruction}

Given the following financial data for ${stock.name} (${stock.code}), generate a structured investment memo.

COMPANY: ${stock.name} (${stock.code})
SECTOR: ${stock.sector} — ${stock.industry}
PRICE: ${stock.currency} ${stock.price} | MARKET CAP: ${stock.marketCap}
DESCRIPTION: ${stock.summary}
REPORTING PERIOD: ${stock.period}

KEY FINANCIALS:
- Revenue: ${stock.financials.revenue.value} (${stock.financials.revenue.yoy} YoY)
- Gross Profit: ${stock.financials.grossProfit.value} (${stock.financials.grossProfit.yoy} YoY)
- Operating Profit: ${stock.financials.operatingProfit.value} (${stock.financials.operatingProfit.yoy} YoY)
- Net Profit: ${stock.financials.netProfit.value} (${stock.financials.netProfit.yoy} YoY)
- Gross Margin: ${stock.financials.grossMargin}
- Operating Margin: ${stock.financials.operatingMargin}
- Profit Margin: ${stock.financials.profitMargin}
- P/E: ${stock.financials.pe} | Forward P/E: ${stock.financials.forwardPe}
- ROE: ${stock.financials.roe}
- Free Cash Flow: ${stock.financials.freeCashflow}
- Cash: ${stock.financials.cashPosition}
- AI Investment: ${stock.financials.aiInvestment}

SEGMENTS:
${stock.segments.map((s) => `- ${s.name}: ${s.revenue} (${s.growth})`).join("\n")}

${formatInstruction}

Be specific, use numbers from the data, and be opinionated. Do NOT be wishy-washy.`;

  const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 2500,
      stream: true,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!apiResponse.ok) {
    const errText = await apiResponse.text();
    return Response.json(
      { error: `Anthropic API error (${apiResponse.status}): ${errText}` },
      { status: apiResponse.status }
    );
  }

  return new Response(apiResponse.body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
