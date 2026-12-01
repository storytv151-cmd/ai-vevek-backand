import { messaging } from "firebase-admin";

export const sendNotification = async (notification) => {
  const tokens = removeEmptyToken(notification.tokens, ["", null, undefined]);

  // if (tokens.length) {
  //   messaging()
  //     .sendEachForMulticast(notification)
  //     .then(async (response) => {
  //       console.log(
  //         "Notification Send Successfully....",
  //         new Date(),
  //         notification.data.type
  //       );
  //     })
  //     .catch((error) => {
  //       console.log("Error sending message:", error);
  //     });
  // }

  if (tokens.length) {
    messaging()
      .sendEachForMulticast(notification)
      .then(async (response) => {
        // console.log(response.responses, "????????????");c:\Users\Windows\Desktop\work\homeProduct\Backend_PROJECT_FORMATE\src\helper\textNotification.ts

        // console.log(
        //   "Notification Send Successfully....",
        //   new Date(),
        //   notification.data.type
        // );

        const invalidTokens = [];
        response.responses.forEach((resp, idx) => {
          // console.log("Response", resp);
          if (!resp.success) {
            // console.log(resp.error);
            // console.log("Failed to send notification to", tokens[idx]);
            const errorCode = resp.error ? resp.error.code : null;
            if (
              errorCode === "messaging/invalid-registration-token" ||
              errorCode === "messaging/registration-token-not-registered"
            ) {
              invalidTokens.push(tokens[idx]);
            }
          } else {
            // console.log(
            //   "Successfully sent notification tooooooooo",
            //   tokens[idx]
            // );
          }
        });
      })
      .catch((error) => {
        console.log("Error sending message:", error);
      });
  }
};

export const removeEmptyToken = (arr: string[], value: string[]) => {
  var i = 0;
  if (!arr.length) return [];
  while (i < arr.length) {
    if (value.includes(arr[i])) {
      arr.splice(i, 1);
    } else {
      ++i;
    }
  }
  return arr;
};
