export function asyncOperation(delay: number) {
  return new Promise((resolve, reject) => {
    // Simulating async operation, like fetching data
    setTimeout(() => {
      const result = "Data processed";
      resolve(result); // Resolve with the result
    }, delay); // Simulating a 20s delay
  });
}
