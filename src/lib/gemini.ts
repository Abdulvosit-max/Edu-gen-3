import { GoogleGenAI, Type } from "@google/genai";

let aiClient: GoogleGenAI | null = null;
export function getGemini() {
  if (!aiClient) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not set.");
    }
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return aiClient;
}

export interface SlideData {
  title: string;
  content: string;
  speakerNotes: string;
}

export async function generateEducationalChat(history: {role: "user"|"model", text:string}[], message: string) {
  const ai = getGemini();
  const chat = ai.chats.create({
    model: "gemini-3-flash-preview",
    config: {
      systemInstruction: "Siz ta'limga ixtisoslashgan yordamchisiz (Sizning ismingiz Edu-Gen). " + 
        "Foydalanuvchilarga do'stona va foydali ma'lumotlar bilan o'zbek tilida yordam bering.",
      temperature: 0.7,
    }
  });

  // Replay history
  // Using sendMessage directly for simple multi-turn simulation by prompting with history
  // GenAI @google/genai native chat maintains state internally, but since it's stateless here, we construct it:
  
  const historyText = history.map(h => `${h.role === 'user' ? 'Foydalanuvchi' : 'Edu-Gen'}: ${h.text}`).join('\n\n');
  const fullPrompt = historyText ? `${historyText}\n\nFoydalanuvchi: ${message}` : `Foydalanuvchi: ${message}`;
  
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: fullPrompt,
    config: {
        systemInstruction: "Siz ta'limga ixtisoslashgan yordamchisiz (Sizning ismingiz Edu-Gen). " + 
        "Foydalanuvchilarga do'stona va foydali ma'lumotlar bilan o'zbek tilida yordam bering. Siz faqat javobni o'zini qaytaring.",
    }
  });
  return response.text || "Kechirasiz, xatolik yuz berdi.";
}

export async function generateEducationalImage(prompt: string) {
  const ai = getGemini();
  const enhancedPrompt = `Educational context, high quality, flat vector illustration or 3D render style, clean background: ${prompt}`;
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: { parts: [{ text: enhancedPrompt }] },
    config: {
      imageConfig: {
        aspectRatio: "16:9",
      }
    }
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/jpeg;base64,${part.inlineData.data}`;
    }
  }
  throw new Error("Rasm yaratilmadi. Yana urinib ko'ring.");
}

export interface TestData {
  question: string;
  options: string[];
  correctAnswer: string;
}

export async function generateEducationalTests(topic: string, difficulty: string): Promise<TestData[]> {
  const ai = getGemini();
  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `Quyidagi mavzu uchun 10 ta test savolini tayyorlang: "${topic}". Qiyinchilik darajasi: "${difficulty}". Har bir savol 4 ta variantdan iborat bo'lsin va to'g'ri javobni alohida ajratib ko'rsating. Barcha o'zbek tilida bo'lsin.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING, description: "Test savoli" },
            options: { type: Type.ARRAY, items: { type: Type.STRING }, description: "4 ta variant (masalan, A, B, C, D bilan emas, faqat matn)" },
            correctAnswer: { type: Type.STRING, description: "To'g'ri variant matni" }
          },
          required: ["question", "options", "correctAnswer"]
        }
      }
    }
  });

  const text = response.text;
  if (!text) throw new Error("Javob bo'sh keldi.");
  return JSON.parse(text) as TestData[];
}

export async function generateEducationalSlides(topic: string): Promise<SlideData[]> {
  const ai = getGemini();
  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `Quyidagi mavzu uchun 12 ta slayd tayyorlang: "${topic}". Har bir slaydning sarlavhasi, qisqacha mazmuni (tafsilotli kontent, markdown formatida) va so'zlovchi uchun izohlari bo'lsin.
Bundan tashqari, har bir slaydning mazmuni vizual jozibador bo'lishi uchun quyidagi formatda har bir slayd matnining oxirida bitta rasm qo'shing:
![tavsif](https://image.pollinations.ai/prompt/{mavzuga_oid_inglizcha_kalit_soz}?width=800&height=400&nologo=true)
Barcha ma'lumotlar o'zbek tilida bo'lsin va aynan 12 ta qismdan iborat bo'lsin.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Slayd sarlavhasi" },
            content: { type: Type.STRING, description: "Slaydning asosiy qismi (markdown formatida punktlar)" },
            speakerNotes: { type: Type.STRING, description: "So'zlovchi uchun qo'shimcha ma'lumotlar" }
          },
          required: ["title", "content", "speakerNotes"]
        }
      }
    }
  });

  const text = response.text;
  if (!text) throw new Error("Javob bo'sh keldi.");
  return JSON.parse(text) as SlideData[];
}

export async function analyzeTestResults(topic: string, difficulty: string, tests: TestData[], userAnswers: Record<number, string>): Promise<string> {
  const ai = getGemini();
  
  const historyText = tests.map((t, i) => {
    const userAns = userAnswers[i] || "Javob berilmagan";
    return `${i + 1}. Savol: ${t.question}\nTo'g'ri javob: ${t.correctAnswer}\nFoydalanuvchi javobi: ${userAns}`;
  }).join("\n\n");

  const prompt = `Foydalanuvchi quyidagi mavzuda test ishladi: "${topic}" (${difficulty} daraja).\n\nNatijalar:\n${historyText}\n\nIltimos, foydalanuvchining natijasini tahlil qiling. 100 ballik tizimda reyting bering va qaysi mavzularda oqsayotganini yoki qanday yutuqlarga erishganini tushuntiring. Xatolarini to'g'rilash uchun qisqacha maslahat bering. Tahlil faqat o'zbek tilida (Markdown formatida) bo'lsin.`;

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: prompt
  });

  return response.text || "Kechirasiz, tahlil qilib bo'lmadi.";
}
