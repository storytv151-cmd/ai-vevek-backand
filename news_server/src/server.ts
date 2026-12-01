import path from "path";
import cors from "cors";
import express from "express";
import { startServer } from "./utility/startServer";
import { rootRouter } from "./routes";
import { APIError } from "./errors/apiError";
import { StatusCodes } from "http-status-codes";
import { errorMiddleware } from "./middlewares/errorMiddleware";
import { ListenToRedisEvents } from "./utility/stroreChatsToDB";

// CATCH ASYNC ERRORS IN EXPRESS WITHOUT USING TRY/CATCH BLOCK
require("express-async-errors");

// LOAD ENV VARS
require("dotenv").config();

// INITIALISE FIREBASE
import { firebase } from "./utility/firebase";
firebase();

const app = express();
const port = Number(process.env.PORT) || 5005;

// FOR PARSING REQUEST BODY
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(
  cors({
    origin: true,
    credentials: true,
    exposedHeaders: "x-auth-token",
  })
);

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "./public")));

import cron from "node-cron";
import { fetchingNews } from "./utility/fetchingNews";

const countries = {
  us: process.env.GEMINI_API_KEY_FOR_NEWS_1,
  in: process.env.GEMINI_API_KEY_FOR_NEWS_2,
  gb: process.env.GEMINI_API_KEY_FOR_NEWS_3,
  au: process.env.GEMINI_API_KEY_FOR_NEWS_1,
  br: process.env.GEMINI_API_KEY_FOR_NEWS_2,
  ca: process.env.GEMINI_API_KEY_FOR_NEWS_3,
  cn: process.env.GEMINI_API_KEY_FOR_NEWS_1,
  fr: process.env.GEMINI_API_KEY_FOR_NEWS_2,
  de: process.env.GEMINI_API_KEY_FOR_NEWS_3,
  it: process.env.GEMINI_API_KEY_FOR_NEWS_1,
  jp: process.env.GEMINI_API_KEY_FOR_NEWS_2,
};

const categories = [
  "general",
  "world",
  "nation",
  "business",
  "technology",
  "entertainment",
  "sports",
  "science",
  "health",
];

const cronExpression = "0 5,12,17,22 * * *"; // At minute 0 past hour 5, 12, 17, and 22 daily
cron.schedule(cronExpression, async () => {
  console.log("Running news fetch task at", new Date().toLocaleString());

  for (const country in countries) {
    try {
      for (const category of categories) {
        await fetchingNews({
          country,
          category,
          apiKey: countries[country],
        });
      }
    } catch (err) {
      console.error(`Error fetching news for ${country}:`, err);
    }
  }
});

// setTimeout(async () => {
//   for (const country in countries) {
//     try {
//       for (const category of categories) {
//         await fetchingNews({
//           country,
//           category,
//           apiKey: countries[country],
//         });
//       }
//     } catch (err) {
//       console.error(`Error fetching news for ${country}:`, err);
//     }
//   }
// }, 2000);

// FOR LOGGING REQUESTS TO DEBUG
app.use((req, _, next) => {
  const info =
    req.method +
    " " +
    req.url +
    "   " +
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  console.log("API HIT -------------->", info, "\n|\nv\n|\nv\n");

  console.log("req query:-", req.query);
  console.log("req body:-", req.body);
  next();
});
// FOR ROUTES
app.use(rootRouter);

// FOR INVALID PATHS
app.all("*", (req, _) => {
  throw new APIError(
    StatusCodes.NOT_FOUND,
    `Requested URL ${req.path} not found`
  );
});

// CENTRAL ERROR MIDDLEWARE
app.use(errorMiddleware);

startServer(app, port).then(() => ListenToRedisEvents());
