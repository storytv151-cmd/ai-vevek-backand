"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GPTs_router = void 0;
const express_1 = __importDefault(require("express"));
const GPTs_controller_1 = require("../controllers/user/GPTs.controller");
const validateJWT_1 = require("../middlewares/validateJWT");
const GPTs_router = express_1.default.Router();
exports.GPTs_router = GPTs_router;
GPTs_router.post("/create", validateJWT_1.validateJWT, GPTs_controller_1.createGptsForUsersController);
GPTs_router.get("/categories", validateJWT_1.validateJWT, GPTs_controller_1.getAllCategoriesNamesController);
GPTs_router.get("/all", validateJWT_1.validateJWT, GPTs_controller_1.getAllGptsForUsersController);
GPTs_router.delete("/all", validateJWT_1.validateJWT, GPTs_controller_1.deleteAllGptsForUsersController);
GPTs_router.post("/rate-review", validateJWT_1.validateJWT, GPTs_controller_1.giveRatingAndReviewController);
GPTs_router.get("/search", validateJWT_1.validateJWT, GPTs_controller_1.searchGPTsController);
GPTs_router.get("/:id", validateJWT_1.validateJWT, GPTs_controller_1.getGptByIdForUsersController);
GPTs_router.patch("/:id", validateJWT_1.validateJWT, GPTs_controller_1.updateGptByIdForUsersController);
GPTs_router.delete("/:id", validateJWT_1.validateJWT, GPTs_controller_1.deleteGptByIdForUsersController);
//# sourceMappingURL=GPTs.route.js.map