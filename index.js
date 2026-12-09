import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import axios from "axios";

// --- CONFIGURAÇÃO CHAVE DE ACESSO (GEMINI) ---
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.error(
    "ERRO: A variável de ambiente GEMINI_API_KEY não está definida.",
  );
  process.exit(1);
}

const MODEL_ID = process.env.GEMINI_MODEL || "gemini-3.6-flash";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_ID}:generateContent`;

console.log(
  `✅ Token GEMINI carregado. Início: ${GEMINI_API_KEY.substring(0, 7)}...`,
);
console.log(`✅ API de Geração configurada para o modelo ${MODEL_ID}.`);

// --- CONFIGURAÇÃO EXPRESS E CORS ---
const allowedOrigins = [
  "https://chef-claude-pi-nine.vercel.app",
  "http://localhost:5173",
];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
};

const app = express();
app.use(cors(corsOptions));
app.use(express.json());

app.get("/", (req, res) => {
  res.send("Chef Claude API online 🍳");
});

const PORT = process.env.PORT || 3001;

// Esquema JSON para resposta estruturada
const RECIPE_SCHEMA = {
  type: "OBJECT",
  properties: {
    name: { type: "STRING" },
    description: { type: "STRING" },
    ingredients: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          item: { type: "STRING" },
          quantity: { type: "STRING" },
          unit: { type: "STRING" },
        },
        propertyOrdering: ["item", "quantity", "unit"],
      },
    },
    instructions: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
  },
  propertyOrdering: ["name", "description", "ingredients", "instructions"],
};

// --- ROTA DE GERAÇÃO DE RECEITA ---
app.post("/api/recipe", async (req, res) => {
  const { ingredients } = req.body;

  if (!ingredients || !Array.isArray(ingredients) || ingredients.length === 0) {
    return res.status(400).json({
      error:
        "Requisição inválida: Por favor insira ingredientes, a lista não pode ficar vazia.",
    });
  }

  console.log("🧾 Requisição recebida com os ingredientes:", ingredients);

  const ingredientList = ingredients.join(", ");

  const systemInstruction = `You are Chef Claude, a world-class chef who only speaks Portuguese. Generate one complete recipe in Portuguese using ONLY the provided ingredients. Your response MUST strictly adhere to the provided JSON schema. Do not include any introductory text, markdown formatting, or text outside the JSON object.`;
  const userQuery = `Generate a recipe using ONLY these ingredients: ${ingredientList}.`;

  const payload = {
    contents: [{ parts: [{ text: userQuery }] }],
    systemInstruction: { parts: [{ text: systemInstruction }] },
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: RECIPE_SCHEMA,
      maxOutputTokens: 8192,
    },
  };

  try {
    const geminiResponse = await axios.post(API_URL, payload, {
      timeout: 120000,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_API_KEY,
      },
    });

    const candidate = geminiResponse.data.candidates?.[0];
    const jsonText = candidate?.content?.parts?.[0]?.text;

    if (!jsonText) {
      throw new Error(
        "Gemini API returned an empty or invalid candidate response.",
      );
    }

    const recipeObject = JSON.parse(jsonText);

    res.json({ recipe: recipeObject });
  } catch (error) {
    const status = error.response?.status || 500;
    const errorDetails = error.response?.data?.error?.message || error.message;

    console.error("❌ Erro Gemini:", status, errorDetails);

    res.status(500).json({
      error: "Erro no servidor durante a geração de receita (Gemini API).",
      details: errorDetails,
      status_code: status,
    });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Chef Claude API online 🍳 (port ${PORT})`);
});
