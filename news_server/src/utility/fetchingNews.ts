import axios from "axios";
import { createNews, findNews } from "../services/news.service";
import { GoogleGenAI } from "@google/genai";

export async function fetchingNews({
  category,
  // lang,
  country,
  apiKey,
}: {
  category: string;
  // lang: string;
  country: string;
  apiKey: string;
}) {
  // let response = await axios.get(
  //   `https://api.mediastack.com/v1/news?access_key=${process.env.NEWS_API_KEY}&countries=${country}`
  // );

  // if (response.status != 200) {
  //   return false;
  // }

  // console.log(response.data);

  const { data } = await axios.get("https://gnews.io/api/v4/top-headlines", {
    params: {
      category,
      lang: "en",
      country,
      apikey: process.env.GNEWS_API_KEY,
      max: 5,
    },
  });

  // for (const news of response.data.data) {
  for (const news of data.articles) {
    let checkNews = await findNews({
      query: {
        $or: [{ title: news.title }, { description: news.description }],
      },
    });
    if (checkNews) {
      console.log("News already exists, skipping:", news.title);

      continue;
    }

    let summarizedText = await summarizeText(news, apiKey);

    await createNews({
      title: news.title,
      description: news.description,
      content: summarizedText,
      url: news.url,
      image: news.image,
      published_at: news.publishedAt,
      language: news.lang,
      source: news.source.name,
      sourceUrl: news.source.url,
      country,
      category,
      impressions: Math.floor(Math.random() * (500 - 300 + 1)) + 300,
      chatWithAI: Math.floor(Math.random() * (150 - 250 + 1)) + 250,
    });
  }
}

export async function summarizeText(data: any, apiKey: string) {
  const ai = new GoogleGenAI({ apiKey });

  const groundingTool = {
    googleSearch: {},
  };

  // const config = {
  //   tools: [groundingTool],
  // };

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: JSON.stringify(data),
    config: {
      thinkingConfig: {
        thinkingBudget: 0, // Disables thinking
      },
      tools: [groundingTool],
      systemInstruction: `You are a professional news writer.
Based only on the information in the provided news article object (title, description, and content), write a long, detailed, and complete article in fluent English.

Instructions:

Expand the provided content into a well-written, full-length news article.

Use only the information in the given fields.

Do not add any extra information or assumptions.

Do not include any lists, arrays, bullet points, or JSON formatting in your output.

Do not reference the structure of the input (like "Title:" or "Content:").

Do not include a summary or extra metadata.

The final output must read like a professional news article from a reputable outlet.

Your goal is to turn the raw input into a natural, in-depth, informative news report in minimum 600 words and maximum 3000 words.`,
    },
  });

  console.log("\n\n\nSummarized Text:\n\n", response.text);

  return response.text;
}
