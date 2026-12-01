export function asyncOperation() {
  return new Promise((resolve, reject) => {
    // Simulating async operation, like fetching data
    setTimeout(() => {
      const result = "Data processed";
      resolve(result); // Resolve with the result
    }, 20000); // Simulating a 20s delay
  });
}
