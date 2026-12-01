"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startServer = exports.httpServer = exports.io = exports.redisClientDuplicate = exports.redisClient = void 0;
const connectToDB_1 = require("./connectToDB");
const createRedisClient_1 = require("./createRedisClient");
const redis_event_1 = require("./redis-event");
exports.io = require("socket.io")(); // Declare io here to make it accessible in other files
const startServer = async (app, port) => {
    try {
        // Connect to the database
        await (0, connectToDB_1.connectToDB)();
        // Create redis client
        const { r, r_d } = await (0, createRedisClient_1.createRedisClient)();
        exports.redisClient = r;
        // Duplicate client for pub/sub
        exports.redisClientDuplicate = r_d;
        const http = require("http").createServer(app);
        exports.httpServer = app.listen(port, () => {
            console.log(`server started at port: ${port} with environment set as "${process.env.NODE_ENV}" \n`);
        });
        exports.io.attach(http, {
            cors: {
                origin: "*",
                methods: ["GET", "POST"],
                allowedHeaders: ["x-auth-token"],
                credentials: true,
            },
        });
        await (0, redis_event_1.subscribeToRedisChannel)();
    }
    catch (error) {
        console.log("Server failed to start:", error);
        process.exit(1);
    }
};
exports.startServer = startServer;
//# sourceMappingURL=startServer.js.map