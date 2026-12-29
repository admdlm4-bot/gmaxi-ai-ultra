const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.AI_API_KEY;
const API_URL = process.env.AI_API_URL;
const MODEL = process.env.AI_MODEL;

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");

  const pathname = new URL(req.url, "http://localhost").pathname;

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

  if (req.method !== "POST" || pathname !== "/api/chat") {
    res.writeHead(404);
    return res.end("Not found");
  }

  let body = "";

  req.on("data", chunk => {
    body += chunk.toString();
    if (body.length > 30000) {
      res.writeHead(413);
      res.end("Request too large");
      req.destroy();
    }
  });

  req.on("end", async () => {
    if (res.writableEnded) return;

    try {
      if (!API_KEY || !API_URL || !MODEL) {
        throw new Error("محرك الذكاء الاصطناعي غير مجهز.");
      }

      const data = JSON.parse(body);

      if (
        typeof data.message !== "string" ||
        !data.message.trim()
      ) {
        throw new Error("اكتب سؤالاً صحيحاً.");
      }

      const history = Array.isArray(data.history)
        ? data.history.slice(-12).filter(item =>
            ["user", "assistant"].includes(item.role) &&
            typeof item.content === "string"
          )
        : [];

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${API_KEY}`
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            {
              role: "system",
              content: "أنت GMAXI AI، مساعد ذكي ومتعدد اللغات. أجب بدقة ووضوح."
            },
            ...history,
            {
              role: "user",
              content: data.message.trim()
            }
          ]
        }),
        signal: AbortSignal.timeout(45000)
      });

      if (!response.ok) {
        throw new Error("فشل الاتصال بمحرك الذكاء الاصطناعي.");
      }

      const result = await response.json();
      const reply = result.choices?.[0]?.message?.content;

      if (typeof reply !== "string" || !reply.trim()) {
        throw new Error("لم يصل رد صالح.");
      }

      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8"
      });

      res.end(JSON.stringify({ reply }));

    } catch (error) {
      if (res.writableEnded) return;

      res.writeHead(500, {
        "Content-Type": "application/json; charset=utf-8"
      });

      res.end(JSON.stringify({
        error: error.message || "حدث خطأ."
      }));
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("GMAXI AI ULTRA running on port " + PORT);
});
