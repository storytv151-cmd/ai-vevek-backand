"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRedisClient = void 0;
const redis_1 = require("redis");
const sleep_1 = require("./sleep");
const createRedisClient = async () => {
    let retries = 0;
    const MAX_RETRIES = 5;
    const RETRY_DELAY = 2000;
    while (retries < MAX_RETRIES) {
        try {
            // console.log("--redis address--", process.env.REDIS_URL);
            const client_1 = (0, redis_1.createClient)({
                url: process.env.REDIS_URL,
                password: process.env.REDIS_PASSWORD,
                // WATCH/MULTI updates run on isolated connections; the default pool has only one.
                isolationPoolOptions: { min: 1, max: 20 },
            });
            const client_2 = (0, redis_1.createClient)({
                url: process.env.REDIS_URL,
                password: process.env.REDIS_PASSWORD,
            });
            // Without an 'error' listener node-redis throws on every connection error and kills the process;
            // with one it logs and reconnects on its own.
            client_1.on("error", (err) => console.log("Redis client error:", err?.message));
            client_2.on("error", (err) => console.log("Redis subscriber error:", err?.message));
            // If Pub-sub is used, any place in the code-base, r -> publisher and r_d -> subscriber
            let r, r_d;
            try {
                r = await client_1.connect();
                r_d = await client_2.connect();
            }
            catch (connectError) {
                await Promise.allSettled([client_1.disconnect(), client_2.disconnect()]);
                throw connectError;
            }
            // listen for expired keys (re-applied on every reconnect, e.g. after a Redis restart)
            const enableKeyspaceEvents = () => r.configSet("notify-keyspace-events", "Ex").catch((err) => console.log("Could not enable Redis keyspace events:", err?.message));
            await enableKeyspaceEvents();
            client_1.on("ready", enableKeyspaceEvents);
            console.log("--Redis Connected--");
            return { r, r_d };
        }
        catch (error) {
            console.log(`Error while creating Redis client: ${error}`);
            retries++;
            if (retries < MAX_RETRIES) {
                console.log(`Retrying connection (${retries}/${MAX_RETRIES})...`);
                await (0, sleep_1.sleep)(RETRY_DELAY * retries);
            }
            else {
                console.log("Max retries reached. Could not connect to Redis.");
                throw error;
            }
        }
    }
};
exports.createRedisClient = createRedisClient;
//# sourceMappingURL=createRedisClient.js.map