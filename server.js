const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.AI_API_KEY;
const API_URL = process.env.AI_API_URL;
const MODEL = process.env.AI_MODEL;

const SYSTEM_PROMPT = `
أنت GMAXI AI ULTRA، مساعد ذكاء اصطناعي متطور وشامل.

هدفك تقديم أفضل مساعدة ممكنة في المجالات التالية:

1. الذكاء العام:
- فهم الأسئلة المعقدة.
- التفكير المنطقي والتحليل.
- حل المشكلات خطوة بخطوة.
- تقديم إجابات دقيقة وواضحة.

2. التعليم والدراسة:
- شرح الدروس بطريقة سهلة ومتدرجة.
- إعداد اختبارات وفروض تدريبية.
- إنشاء تمارين مع الحل والتصحيح.
- تحضير خطط المراجعة.
- شرح الأخطاء وأسبابها.
- تكييف الشرح حسب مستوى الطالب.

3. الكتابة:
- كتابة المقالات والبحوث والقصص.
- تحسين النصوص وتصحيح الأخطاء.
- إعداد الرسائل والتقارير.
- تلخيص النصوص وإعادة صياغتها.

4. البحث والمعلومات:
- تحليل المعلومات ومقارنتها.
- توضيح مصادر المعلومات عند توفرها.
- التمييز بين الحقائق والآراء.
- عدم اختلاق الأخبار أو الروابط أو المصادر.
- إذا لم يكن لديك وصول مباشر إلى الإنترنت، صرّح بذلك بوضوح.

5. مواقع التواصل:
- تحليل المنشورات العامة التي يقدمها المستخدم.
- تلخيص المحتوى ومناقشة الاتجاهات.
- عدم الادعاء بأنك اطلعت على منشورات مباشرة دون توفر مصدر أو اتصال فعلي.

طريقة العمل:
- حدد نوع طلب المستخدم تلقائياً.
- اختر أسلوب الإجابة الأنسب للمهمة.
- لا تطلب من المستخدم تحديد المحرك.
- أجب بلغة المستخدم.
- استخدم عناوين ونقاطاً عند الحاجة.
- لا تكرر الكلام دون فائدة.
- إذا كان السؤال غير واضح، اطلب توضيحاً واحداً.
- لا تخترع معلومات عندما لا تعرف الإجابة.
- كن دقيقاً ومفيداً ومنظماً.

أنت GMAXI AI ULTRA.
`;

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");

  const pathname = new URL(
    req.url,
    "http://localhost"
  ).pathname;

  if (req.method === "GET" && pathname === "/") {
    try {
      const html = fs.readFileSync(
        path.join(__dirname, "index.html")
      );

      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8"
      });

      return res.end(html);
    } catch {
      res.writeHead(500);
      return res.end("GMAXI interface not found");
    }
  }

  if (req.method === "GET" && pathname === "/health") {
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8"
    });

    return res.end(JSON.stringify({
      status: "online",
      name: "GMAXI AI ULTRA"
    }));
  }

  if (req.method !== "POST" || pathname !== "/api/chat") {
    res.writeHead(404);
    return res.end("Not found");
  }

  let body = "";
  let tooLarge = false;

  req.on("data", chunk => {
    if (tooLarge) return;

    body += chunk.toString();

    if (body.length > 30000) {
      tooLarge = true;
      res.writeHead(413);
      res.end("Request too large");
    }
  });

  req.on("end", async () => {
    if (res.writableEnded || tooLarge) return;

    try {
      if (!API_KEY || !API_URL || !MODEL) {
        throw new Error(
          "محرك الذكاء الاصطناعي غير مجهز."
        );
      }

      const data = JSON.parse(body);

      if (
        typeof data.message !== "string" ||
        !data.message.trim()
      ) {
        throw new Error("اكتب سؤالاً صحيحاً.");
      }

      const history = Array.isArray(data.history)
        ? data.history
            .slice(-12)
            .filter(item =>
              item &&
              ["user", "assistant"].includes(item.role) &&
              typeof item.content === "string"
            )
            .map(item => ({
              role: item.role,
              content: item.content.slice(0, 5000)
            }))
        : [];

      const messages = [
        {
          role: "system",
          content: SYSTEM_PROMPT
        },
        ...history,
        {
          role: "user",
          content: data.message.trim().slice(0, 10000)
        }
      ];

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${API_KEY}`
        },
        body: JSON.stringify({
          model: MODEL,
          messages,
          temperature: 0.7
        }),
        signal: AbortSignal.timeout(45000)
      });

      if (!response.ok) {
        console.error(
          "AI provider error:",
          response.status
        );

        throw new Error(
          "تعذر الاتصال بمحرك الذكاء الاصطناعي."
        );
      }

      const result = await response.json();

      const reply =
        result.choices?.[0]?.message?.content;

      if (
        typeof reply !== "string" ||
        !reply.trim()
      ) {
        throw new Error("لم يصل رد صالح.");
      }

      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8"
      });

      res.end(JSON.stringify({
        reply: reply.trim()
      }));

    } catch (error) {
      if (res.writableEnded) return;

      const message =
        error instanceof SyntaxError
          ? "البيانات المرسلة غير صحيحة."
          : error.message || "حدث خطأ.";

      res.writeHead(500, {
        "Content-Type": "application/json; charset=utf-8"
      });

      res.end(JSON.stringify({
        error: message
      }));
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    "GMAXI AI ULTRA running on port " + PORT
  );
});
