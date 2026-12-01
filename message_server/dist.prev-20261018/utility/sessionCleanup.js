"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ownedSessionIds = exports.deleteSessionsCompletely = void 0;
const mongoose_1 = require("mongoose");
const session_model_1 = require("../models/session.model");
const project_model_1 = require("../models/project.model");
const archive_model_1 = require("../models/archive.model");
const message_service_1 = require("../services/message.service");
const PG_service_1 = require("../services/PG.service");
const startServer_1 = require("./startServer");
// Deletes sessions owned by userId together with everything attached to them: messages, the Redis chat
// cache (so an expiring cache can't write them back), project links, archive entries and project chunks.
const deleteSessionsCompletely = async (userId, sessionIds) => {
    const ids = (sessionIds || []).map(String).filter((id) => mongoose_1.Types.ObjectId.isValid(id));
    if (ids.length === 0)
        return 0;
    const owned = (await session_model_1.SessionModel.find({ _id: { $in: ids }, userId }).select("_id").lean()).map((s) => s._id);
    if (owned.length === 0)
        return 0;
    for (const id of owned) {
        for (const prefix of ["chat", "tempchat"]) {
            const key = `${prefix}:${id}:${userId}`;
            await startServer_1.redisClient.del([key, `shadow_${key}`]);
        }
    }
    await (0, message_service_1.deleteAllMessages)({ query: { sessionId: { $in: owned } } });
    await session_model_1.SessionModel.deleteMany({ _id: { $in: owned }, userId });
    const projects = await project_model_1.ProjectModel.find({ userId, sessionIds: { $in: owned } }).select("_id").lean();
    await project_model_1.ProjectModel.updateMany({ userId }, { $pull: { sessionIds: { $in: owned } } });
    await archive_model_1.ArchiveModel.updateMany({ userId }, { $pull: { sessionId: { $in: owned } } });
    try {
        await (0, PG_service_1.deleteChunksBySessionIds)({
            sessionIds: owned.map(String),
            projectIds: projects.map((p) => String(p._id)),
        });
    }
    catch (error) {
        console.log("Could not delete project chunks of deleted sessions:", error?.message);
    }
    return owned.length;
};
exports.deleteSessionsCompletely = deleteSessionsCompletely;
// Session ids from a request body (single id or array) that really belong to the user.
const ownedSessionIds = async (userId, value) => {
    const ids = (Array.isArray(value) ? value : [value])
        .map((v) => String(v ?? ""))
        .filter((id) => /^[a-f0-9]{24}$/i.test(id));
    if (ids.length === 0)
        return [];
    const found = await session_model_1.SessionModel.find({ _id: { $in: ids }, userId }).select("_id").lean();
    return found.map((s) => String(s._id));
};
exports.ownedSessionIds = ownedSessionIds;
//# sourceMappingURL=sessionCleanup.js.map