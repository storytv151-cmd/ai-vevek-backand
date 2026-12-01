"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ArchiveModel = void 0;
const mongoose_1 = require("mongoose");
const archiveSchema = new mongoose_1.Schema({
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "user",
    },
    sessionId: [
        {
            type: mongoose_1.Schema.Types.ObjectId,
            ref: "session",
        },
    ],
}, { timestamps: true });
archiveSchema.index({ userId: 1 }, { unique: true });
exports.ArchiveModel = (0, mongoose_1.model)("archive", archiveSchema);
//# sourceMappingURL=archive.model.js.map