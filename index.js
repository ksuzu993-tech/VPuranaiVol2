const express = require("express");
const line = require("@line/bot-sdk");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const lineConfig = {
  channelSecret: process.env.LINE_CHANNEL_SECRET,
  channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN,
};

const client = new line.Client(lineConfig);
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash" });

// Vol.1（LINE登録者全員向け）
const VOL1_PAGE_URL = "https://ksuzu993-tech.github.io/vip-uranai/";

// Vol.2（Brain購入者向け）★この2行を書き換えてください
const VOL2_PAGE_URL = "ここにVol.2ページのURL";
const VOL2_KEYWORD = "ここに購入者用の合言葉";

// 会話履歴管理
const conversationHistory = new Map();

function getHistory(userId) {
  if (!conversationHistory.has(userId)) conversationHistory.set(userId, []);
  return conversationHistory.get(userId);
}

function addToHistory(userId, role, text) {
  const history = getHistory(userId);
  history.push({ role, parts: [{ text }] });
  if (history.length > 10) history.shift();
}

// Gemini AI応答
async function generateAIResponse(userId, userMessage) {
  try {
    const chat = model.startChat({
      history: [
        {
          role: "user",
          parts: [{ text: "あなたは占いプロンプトの公式LINE案内アシスタントです。LINE登録者特典の「占いMODシステム」と、Brain購入者特典の「診断MODシステム Vol.2」の使い方を、親切丁寧にサポートしてください。Vol.2のURLや合言葉は絶対に教えず、教材内の案内を見るよう伝えてください。" }],
        },
        {
          role: "model",
          parts: [{ text: "承知しました！占いプロンプトの案内アシスタントとしてお手伝いします😊" }],
        },
        ...getHistory(userId),
      ],
      generationConfig: { maxOutputTokens: 500, temperature: 0.7 },
    });
    const result = await chat.sendMessage(userMessage);
    const response = result.response.text();
    addToHistory(userId, "user", userMessage);
    addToHistory(userId, "model", response);
    return response;
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "申し訳ございません、現在システムエラーが発生しています。しばらく経ってから再度お試しください🙏";
  }
}

// キーワード処理
function getKeywordResponse(text) {
  const t = text.trim();

  // Vol.2（購入者限定）
  if (t === VOL2_KEYWORD) {
    return `🎁 ご購入ありがとうございます！\n\n✨ 診断MODシステム Vol.2（購入者限定）\n→ ${VOL2_PAGE_URL}\n\nテーマ・モチーフ・深掘りMODを選んで、当たる16タイプ診断AIを作れます🔮\n\n※このURLは購入者限定です。第三者への共有はご遠慮ください。`;
  }

  // Vol.1（LINE登録者特典）
  if (t === "特典" || t === "とくてん" || t === "限定特典") {
    return `🎁 友だち限定特典をお届けします！\n\n✨ 占いMODシステム\n→ ${VOL1_PAGE_URL}\n\n好きな占いベースにMODを重ねて、あなただけのオリジナル占いAIを作れます🔮`;
  }

  // 使い方
  if (t === "使い方" || t === "つかいかた" || t === "ヘルプ" || t === "help") {
    return `📖 使い方ガイドです！\n\n①「特典」と送るとページのURLが届きます\n②ページで項目を選ぶ\n③プロンプトをコピー\n④Geminiのスキルの指示欄に貼り付け\n⑤話しかけるとスタート✨\n\n【キーワード一覧】\n🎁「特典」→ 占いMODシステム\n📖「使い方」→ このガイド\n🔮「占い一覧」→ 占いの種類\n\n📘 Brainでご購入の方は、教材内のキーワードを送ってください。`;
  }

  // 占い一覧
  if (t === "占い一覧" || t === "占いの種類" || t === "うらない") {
    return `🔮 使える占いベース一覧です！\n\n⭐ 西洋占星術\n🃏 タロット占い\n🔢 数秘術\n🀄 四柱推命\n🧭 九星気学\n🏮 風水\n🩸 血液型占い\n🐾 動物占い\n🌟 オラクルカード\n\n→ ${VOL1_PAGE_URL}`;
  }

  return null;
}

// メッセージイベント処理
async function handleEvent(event) {
  if (event.type === "follow") {
    return client.replyMessage(event.replyToken, {
      type: "text",
      text: `友達追加ありがとうございます🎉\n\n「特典」と送ると\n占いMODシステムのURLをお届けします✨\n\n「使い方」と送るとガイドが見られます📖`,
    });
  }
  if (event.type !== "message" || event.message.type !== "text") return;

  const userMessage = event.message.text;
  const userId = event.source.userId;

  const keywordResponse = getKeywordResponse(userMessage);
  const text = keywordResponse || (await generateAIResponse(userId, userMessage));
  return client.replyMessage(event.replyToken, { type: "text", text });
}

// Expressサーバー
const app = express();

app.post("/webhook", line.middleware(lineConfig), (req, res) => {
  Promise.all(req.body.events.map(handleEvent))
    .then(() => res.json({ status: "ok" }))
    .catch((err) => {
      console.error("Webhook Error:", err);
      res.status(500).end();
    });
});

app.get("/", (req, res) => res.send("LINE Bot 稼働中🔮"));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`LINE Bot server running on port ${PORT}`));