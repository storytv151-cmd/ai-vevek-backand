// One-off: set an email+password login on a user (e.g. the Play/App Store reviewer account).
// Usage (from user_server):
//   npx ts-node src/scripts/setPassword.ts <email> <password>
//   or after build: node dist/scripts/setPassword.js <email> <password>
// Creates the user (firstName "Aivana", lastName "Reviewer") if no user has that email.
require("dotenv").config();
import mongoose from "mongoose";
import { UserModel } from "../models/user.model";
import { emailQuery, hashPassword, normalizeEmail } from "../utility/password";

const main = async () => {
  const [, , rawEmail, password] = process.argv;
  if (!rawEmail || !password || password.length < 8) {
    console.log("Usage: setPassword <email> <password (min 8 chars)>");
    process.exit(1);
  }
  const email = normalizeEmail(rawEmail);
  await mongoose.connect(process.env.DB_URL);

  const hashed = await hashPassword(password);
  const existing = await UserModel.findOne(emailQuery(email));
  if (existing) {
    await UserModel.updateOne({ _id: existing._id }, { $set: { password: hashed } });
    console.log(`Password set for existing user ${existing._id} (${email})`);
  } else {
    const u = await UserModel.create({
      firstName: "Aivana",
      lastName: "Reviewer",
      email,
      password: hashed,
      deviceId: "",
      deviceType: "",
    });
    console.log(`Created user ${u._id} (${email}) with password`);
  }
  await mongoose.disconnect();
};

main().catch((e) => {
  console.error("setPassword failed:", e?.message);
  process.exit(1);
});
