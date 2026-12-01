import path from "path";
import cors from "cors";
import express from "express";
import { redisClient, startServer } from "./utility/startServer";
import { rootRouter } from "./routes";
import { APIError } from "./errors/apiError";
import { StatusCodes } from "http-status-codes";
import { errorMiddleware } from "./middlewares/errorMiddleware";
import { ListenToRedisEvents } from "./utility/stroreChatsToDB";
import cron from "node-cron";

// CATCH ASYNC ERRORS IN EXPRESS WITHOUT USING TRY/CATCH BLOCK
require("express-async-errors");

// LOAD ENV VARS
require("dotenv").config();
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  const googleCredPath = path.join(__dirname, "../credentials/googleLoginCredential.json");
  if (require("fs").existsSync(googleCredPath)) {
    process.env.GOOGLE_APPLICATION_CREDENTIALS = googleCredPath;
  }
}


// INITIALISE FIREBASE
import { firebase } from "./utility/firebase";
import { updateUser } from "./services/user.service";
import { getAllUsersFCMToken } from "./services/fcm.service";
firebase();

const app = express();
const port = Number(process.env.PORT) || 3001;

// FOR LOGGING REQUESTS TO DEBUG
app.use((req, _, next) => {
  const info =
    req.method +
    " " +
    req.url +
    "   " +
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  console.log("API HIT -------------->", info, "\n|\nv\n|\nv\n");
  next();
});

const cronExpression = "0 0 * * *";
cron.schedule(cronExpression, async () => {
  await updateUser({
    query: {},
    update: { imageLimit: 0, messageLimit: 0, memorableLimit: 0 },
  });
  let getFCM = await getAllUsersFCMToken();

  let notificationObj = {
    fcmToken: getFCM,
    title: "Free Limits Reset 🎉",
    body: "Enjoy your daily free chats, image generation, and smart assistant features on Aivana AI.",
    type: "reset limit notification",
  };

  let event = "notification-sender-server";
  await redisClient.publish(event, JSON.stringify(notificationObj));
});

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
