import moment from "moment";

export function getDateFilter(filterType = "month") {
  const now = new Date();
  switch (filterType.toLocaleLowerCase()) {
    case "recent":
      return {
        from: moment(now).subtract(1, "day").startOf("day").toDate(),
        to: moment(now).toDate(),
      };
    case "today":
      return moment(now).startOf("day").toDate();
    case "yesterday":
      return moment(now).subtract(1, "day").startOf("day").toDate();
    case "week":
      return moment().subtract(7, "days").toDate();
    case "month":
      return moment().subtract(1, "month").toDate();
    case "year":
      return moment().subtract(1, "year").toDate();
    case "10 days":
      return moment().subtract(10, "days").toDate();
    case "15 days":
      return moment().subtract(15, "days").toDate();
    case "30 days":
      return moment().subtract(30, "days").toDate();
    case "60 days":
      return moment().subtract(60, "days").toDate();
    case "90 days":
      return moment().subtract(90, "days").toDate();
    default:
      return moment().subtract(3, "month").toDate(); // Default to 3 months
  }
}
