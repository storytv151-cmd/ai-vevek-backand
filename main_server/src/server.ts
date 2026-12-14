// CATCH ASYNC ERRORS IN EXPRESS WITHOUT USING TRY/CATCH BLOCK.
// Must be the first import: it only wraps route handlers registered after it loads,
// and the routers below are built while ./routes is imported.
import "express-async-errors";
import path from "path";
import cors from "cors";
import express from "express";
import { startServer } from "./utility/startServer";
import { rootRouter } from "./routes";
import { APIError } from "./errors/apiError";
import { StatusCodes } from "http-status-codes";
import { errorMiddleware } from "./middlewares/errorMiddleware";
import { ListenToRedisEvents } from "./utility/stroreChatsToDB";
import { generateJWT } from "./utility/genJWT";
import { generationProxy } from "./routes/generationProxy";

// LOAD ENV VARS
require("dotenv").config();
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  const googleCredPath = path.join(__dirname, "../credentials/googleLoginCredential.json");
  if (require("fs").existsSync(googleCredPath)) {
    process.env.GOOGLE_APPLICATION_CREDENTIALS = googleCredPath;
  }
}
// INITIALISE FIREBASE

const app = express();
const port = Number(process.env.PORT) || 3001;

// Video generation API (message_server). Before the body parsers: uploads are streamed through.
app.use("/v1/generations", cors({ origin: true, credentials: true }), generationProxy);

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
  // never log passwords (email + password login)
  console.log(
    "req body:-",
    req.body && typeof req.body === "object" && "password" in req.body
      ? { ...req.body, password: "***" }
      : req.body
  );
  next();
});

app.get("/", (_, res) => {
  res.status(200).json({ title: "Hii.. There! Why are you here?" });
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

console.log(generateJWT({ id: "695d5e66b7c23430c2cb48ca" }));
