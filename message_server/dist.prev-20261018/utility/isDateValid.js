"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidDate = isValidDate;
const moment = require("moment");
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
function isValidDate(dateString) {
    // Check if the date string matches the required format
    if (!DATE_REGEX.test(dateString)) {
        return false;
    }
    // Parse the date string using moment
    const date = moment(dateString, "YYYY-MM-DD", true);
    // Check if the date is valid
    return date.isValid();
}
//# sourceMappingURL=isDateValid.js.map