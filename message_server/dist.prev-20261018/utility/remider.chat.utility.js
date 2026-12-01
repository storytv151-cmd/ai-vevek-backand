"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseReminder = parseReminder;
exports.getCachedPattern = getCachedPattern;
exports.setCachedPattern = setCachedPattern;
const session_service_1 = require("../services/session.service");
const message_service_1 = require("../services/message.service");
const mongoose_1 = require("mongoose");
const server_1 = require("../server");
// The model is asked for JSON but may wrap it in ```json fences, add prose, or get cut off.
function parseModelJson(text) {
    const raw = String(text || "").trim();
    const unfenced = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    const start = unfenced.indexOf("{");
    const end = unfenced.lastIndexOf("}");
    try {
        return JSON.parse(start >= 0 && end > start ? unfenced.slice(start, end + 1) : unfenced || "{}");
    }
    catch {
        return { isJustResponse: true, message: raw && !raw.startsWith("{") ? raw.slice(0, 1000) : "" };
    }
}
// The user's data is resent with every message; keep the prompt bounded.
const MAX_USER_DATA_CHARS = 12000;
// // Lightweight extraction using regex patterns first
function quickExtract(message, currentTime) {
    const lowerMsg = message.toLowerCase().trim();
    // Check if it's clearly a casual conversation
    const casualPatterns = [
        /^(hi|hello|hey|hy|hye|how are you|what's up|thanks|thank you|ok|okay|yes|no)\b/i,
        /\b(how are you|what's up|good morning|good evening|good night)\b/i,
    ];
    if (casualPatterns.some((p) => p.test(lowerMsg))) {
        return { isCasual: true };
    }
    // // Check for reminder keywords
    // const reminderKeywords =
    //   /\b(remind|reminder|alert|notify|meeting|call|appointment|event)\b/i;
    // const hasReminderKeyword = reminderKeywords.test(lowerMsg);
    // // Check for todo keywords
    // const todoKeywords =
    //   /\b(todo|to-do|task|list|buy|purchase|shopping|groceries|need to|have to|must)\b/i;
    // const hasTodoKeyword = todoKeywords.test(lowerMsg);
    // // Check for time/date patterns
    // const timePatterns = [
    //   /\b(tomorrow|today|tonight|morning|afternoon|evening|night)\b/i,
    //   /\b(\d{1,2}:\d{2}\s*(am|pm)?)\b/i,
    //   /\b(\d{1,2}\s*(am|pm))\b/i,
    //   /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
    //   /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}/i,
    //   /\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})?/,
    // ];
    // const hasDateTime = timePatterns.some((p) => p.test(lowerMsg));
    return {
        isCasual: false,
        // hasReminderKeyword,
        // hasTodoKeyword,
        // hasDateTime,
        // needsAI: hasReminderKeyword || hasTodoKeyword,
    };
}
// Simplified system prompt (50% shorter)
// const COMPACT_SYSTEM_PROMPT = `Today: {TIME}. Extract reminder/todo info.
// Return JSON only:
// - isJustResponse: true ONLY for casual chat OR when asking for clarification OR politely declining OR showing lists
// - isSchedule: true only if has complete date+time for reminder
// - scheduleType: "reminder" or "to-do" or null
// - task: what to do (for reminders)
// - datetime: ISO8601 UTC (only if complete)
// - message: your natural response with emoji
// - title: for todos (the list/category name, e.g., "Shopping List", "Work Tasks")
// - description: array of items/tasks (each item user wants, e.g., ["milk", "bread"])
// - category: inferred category
// Rules:
// 1. Pure casual chat (hi, hello, how are you, thanks) → isJustResponse: true, NO scheduleType, friendly greeting
// 2. Questions/requests unrelated to reminders/todos → isJustResponse: true, NO scheduleType, politely redirect
// 3. User asks for their lists/reminders (show my list, all todos, my reminders) → isJustResponse: true, NO scheduleType, format and display the user's data from context in a nice readable way
// 4. Reminder without time → isJustResponse: true, scheduleType: "reminder", message: ask when
// 5. Reminder with time → isSchedule: true, scheduleType: "reminder", datetime: full ISO, isJustResponse: false
// 6. Todo task → isJustResponse: false, scheduleType: "to-do", title: list name, description: array of items
// 7. Convert to UTC using current time context
// 8. For todos: title = list category (Shopping, Work, Personal, etc.), description = array of actual tasks/items
// 9. When showing user data, parse the context and present it in a friendly, organized format with emojis
// Examples:
// "Hi" → {"isJustResponse": true, "message": "Hey! 👋 How can I help you today?", "scheduleType": null, "title": null, "description": []}
// "Show my todos" → {"isJustResponse": true, "message": "Here are your to-do lists! 📋\n\n📦 Shopping List:\n• Buy milk\n• Buy bread\n\n💼 Work Tasks:\n• Finish report\n\nNeed help with anything else?", "scheduleType": null, "title": null, "description": []}
// "Give me all my reminders" → {"isJustResponse": true, "message": "Here are your reminders! ⏰\n\n• Call John - Dec 28, 5:00 PM\n• Meeting - Dec 29, 10:00 AM\n\nWhat else can I do for you?", "scheduleType": null, "title": null, "description": []}
// "Show all my lists" → {"isJustResponse": true, "message": "Here's everything! 📝\n\n📋 To-Dos:\n• Shopping List: Buy milk, bread\n• Work Tasks: Finish report\n\n⏰ Reminders:\n• Call John - Dec 28, 5:00 PM\n\nAnything else?", "scheduleType": null, "title": null, "description": []}
// "Meeting tomorrow" → {"isJustResponse": true, "scheduleType": "reminder", "message": "Got it! ⏰ What time should I remind you?", "title": null, "description": []}
// "Call at 5pm tomorrow" → {"isSchedule": true, "scheduleType": "reminder", "task": "Call", "datetime": "2025-12-28T11:30:00Z", "message": "Set! 📞 I'll remind you.", "isJustResponse": false, "title": null, "description": []}
// "Buy milk" → {"isJustResponse": false, "scheduleType": "to-do", "title": "Shopping List", "description": ["Buy milk"], "message": "Added to your Shopping List! 🛒 Want to add more items?"}
// "Buy milk and bread" → {"isJustResponse": false, "scheduleType": "to-do", "title": "Shopping List", "description": ["Buy milk", "Buy bread"], "message": "Added 2 items to your Shopping List! 🛒"}
// "Need to complete homework and practice coding" → {"isJustResponse": false, "scheduleType": "to-do", "title": "Personal Tasks", "description": ["Complete homework", "Practice coding"], "message": "Added to your Personal Tasks! 📚 You got this!"}`;
const COMPACT_SYSTEM_PROMPT = `Today: {TIME}. Extract reminder/todo. Return JSON only:
isJustResponse: true for chat/clarification/decline/show lists | false for new tasks
isSchedule: true if complete date+time exists
scheduleType: "reminder"|"to-do"|null
task: action (reminders only)
datetime: ISO8601 UTC (if complete)
message: natural response + emoji
title: list name for todos (Shopping List, Work Tasks, etc)
description: string[] of items
category: inferred
Rules:
1. Chat/greetings→isJustResponse:true, scheduleType:null
2. Unrelated→isJustResponse:true, scheduleType:null, redirect
3. Show lists/reminders→isJustResponse:true, scheduleType:null, format user data nicely
4. Reminder no time→isJustResponse:true, scheduleType:"reminder", ask when
5. Reminder+time→isSchedule:true, scheduleType:"reminder", datetime ISO, isJustResponse:false
6. Todo→isJustResponse:false, scheduleType:"to-do", title=category, description=items[]
7. Create list→isJustResponse:false, scheduleType:"to-do", title=list name, description:[]
8. Update title→isJustResponse:false, scheduleType:"to-do", title=new name, description=existing items
9. Convert to UTC
10. Title=category, description=actual tasks
11. Ambiguous add (no clear list)→isJustResponse:true, scheduleType:"to-do", ask which list, message must request list name
Examples:
"Hi"→{"isJustResponse":true,"message":"Hey! 👋 How can I help?","scheduleType":null,"title":null,"description":[],"operation":null}
"Show todos"→{"isJustResponse":true,"message":"📋 Your Lists:\n\n📦 Shopping:\n• Milk\n• Bread\n\n💼 Work:\n• Finish report","scheduleType":null,"title":null,"description":[],"operation":null}
"Meeting tomorrow"→{"isJustResponse":true,"scheduleType":"reminder","message":"⏰ What time?","title":null,"description":[],"operation":null}
"Call 5pm tomorrow"→{"isSchedule":true,"scheduleType":"reminder","task":"Call","datetime":"2025-12-28T11:30:00Z","message":"📞 Reminder set!","isJustResponse":false,"title":null,"description":[],"operation":null}
"Buy milk"→{"isJustResponse":false,"scheduleType":"to-do","title":"Shopping List","description":["Buy milk"],"message":"🛒 Added to Shopping List!","operation":null}
"Buy milk and bread"→{"isJustResponse":false,"scheduleType":"to-do","title":"Shopping List","description":["Buy milk","Buy bread"],"message":"🛒 Added 2 items!","operation":null}
"Homework and coding"→{"isJustResponse":false,"scheduleType":"to-do","title":"Personal Tasks","description":["Complete homework","Practice coding"],"message":"📚 Added! You got this!","operation":null}
"Add DSA"→{"isJustResponse":true,"scheduleType":"to-do","message":"📝 Got it! Which list should I add DSA to?","title":null,"description":[],"operation":null}
"Add this"→{"isJustResponse":true,"scheduleType":"to-do","message":"📝 Sure! Which list would you like me to add this to?","title":null,"description":[],"operation":null}
"Make a game list"→{"isJustResponse":false,"scheduleType":"to-do","title":"Game","description":[],"message":"🎮 Game list created!","operation":"create"}
"Create a purchase list"→{"isJustResponse":false,"scheduleType":"to-do","title":"Purchase","description":[],"message":"📝 Purchase list created!"}
"Change game title to fun"→{"isJustResponse":false,"scheduleType":"to-do","title":"Fun","description":["existing items from game list"],"message":"✏️ List renamed to Fun!"}
"Rename shopping list to groceries"→{"isJustResponse":false,"scheduleType":"to-do","title":"Groceries","description":["existing items from shopping list"],"message":"✏️ List renamed to Groceries!"}`;
async function parseReminder({ userId, message, previousHistoy, time, }) {
    // console.log(message, "-==-=-=-=-=-=-=-=-");
    // Step 1: Quick pattern matching (no API call)
    // const quickCheck = quickExtract(message, time);
    // //   // Handle casual conversation without AI
    // if (quickCheck.isCasual) {
    //   const casualResponses = [
    //     "Hey! 👋 How can I help you today?",
    //     "Hello! What can I do for you?",
    //     "Hi there! Need to set a reminder or add a todo?",
    //     "Hey! I'm here to help with reminders and tasks!",
    //   ];
    //   return {
    //     isSchedule: false,
    //     task: null,
    //     datetime: null,
    //     message:
    //       casualResponses[Math.floor(Math.random() * casualResponses.length)],
    //     content: message,
    //     isJustResponse: true,
    //     scheduleType: null,
    //     title: null,
    //     description: [],
    //   };
    // }
    //   // Step 2: Only call AI if needed
    //   if (!quickCheck.needsAI) {
    //     return {
    //       isSchedule: false,
    //       task: null,
    //       datetime: null,
    //       message:
    //         "I can help you set reminders or create todo lists. Just let me know what you need!",
    //       content: message,
    //       isJustResponse: true,
    //       scheduleType: null,
    //       title: null,
    //       description: [],
    //     };
    //   }
    // Step 3: Use AI with optimized prompt
    let session = await (0, session_service_1.findSession)({ query: { userId, type: "memorable" } });
    if (!session) {
        session = await (0, session_service_1.createSession)({
            userId: new mongoose_1.Types.ObjectId(userId),
            type: "memorable",
            title: "Memorable Session",
        });
    }
    const systemPrompt = COMPACT_SYSTEM_PROMPT.replace("{TIME}", time);
    const userData = typeof previousHistoy === "string" ? previousHistoy : JSON.stringify(previousHistoy ?? "");
    // Use the smallest/cheapest model available
    const createReminderResponse = (prevId) => server_1.OPEN_AI_PROVIDER.responses.create({
        model: "gpt-4.1-nano", // Cheaper than gpt-4.1-mini
        input: [
            {
                role: "system",
                content: systemPrompt + "this is user's data:- " + userData.slice(-MAX_USER_DATA_CHARS),
            },
            { role: "user", content: message },
        ],
        ...(prevId ? { previous_response_id: prevId } : {}),
        // temperature: 0,
        max_output_tokens: 1000, // 300 cut the JSON off for longer lists
    });
    let response;
    try {
        response = await createReminderResponse(session.lastResId || "");
    }
    catch (error) {
        // An expired/unknown previous_response_id fails every later message: start a fresh chain.
        if (!session.lastResId || ![400, 404].includes(error?.status))
            throw error;
        response = await createReminderResponse("");
    }
    const parsed = parseModelJson(response.output_text);
    // Step 4: Post-process and validate
    const result = {
        isSchedule: parsed.isSchedule || false,
        task: parsed.task || null,
        datetime: parsed.datetime || null,
        message: parsed.message || "Got it!",
        content: message,
        utcTime: parsed.datetime || null,
        expiryTime: parsed.datetime || null,
        category: parsed.category || "",
        type: parsed.type || { recurringType: "one-time", value: "daily" },
        scheduleType: parsed.scheduleType || null,
        title: parsed.title || null,
        description: Array.isArray(parsed.description) ? parsed.description : [],
        isJustResponse: parsed.isJustResponse !== false,
    };
    // console.log(message, "77777777777777777");
    // Save conversation
    await (0, message_service_1.createMessage)({
        sessionId: session._id,
        senderId: new mongoose_1.Types.ObjectId(userId),
        message: String(message || "").split("------")[0],
        role: "USER",
        imageUrl: [],
    });
    await (0, message_service_1.createMessage)({
        sessionId: session._id,
        senderId: new mongoose_1.Types.ObjectId(userId),
        message: result.message,
        role: "BOT",
        imageUrl: [],
    });
    await (0, session_service_1.updateSession)({
        query: { _id: session._id },
        update: { lastResId: response.id },
    });
    return result;
}
// Additional optimization: Cache common patterns
const patternCache = new Map();
function getCachedPattern(message) {
    const normalized = message.toLowerCase().trim();
    return patternCache.get(normalized);
}
function setCachedPattern(message, result) {
    const normalized = message.toLowerCase().trim();
    if (patternCache.size > 100) {
        // Clear cache if too large
        patternCache.clear();
    }
    patternCache.set(normalized, result);
}
//# sourceMappingURL=remider.chat.utility.js.map