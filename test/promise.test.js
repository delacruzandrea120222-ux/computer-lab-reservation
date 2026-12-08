
import { test } from "node:test";
import assert from "node:assert/strict";

// HELPER FUNCTION: SUCCESSFUL PROMISE
const getSuccessfulResult = () => {
  return new Promise((resolve) => {
    resolve("Operation completed successfully.");
  });
};

// HELPER FUNCTION: REJECTED PROMISE
const getFailedResult = () => {
  return new Promise((resolve, reject) => {
    reject(new Error("Operation failed."));
  });
};

// HELPER FUNCTION: ASYNC/AWAIT
const getAsyncResult = async () => {
  return "Async operation completed.";
};

// 1. TEST SUCCESSFULLY RESOLVED PROMISE
test("Promise: should successfully resolve a Promise", async () => {
  const result = await getSuccessfulResult();

  assert.equal(
    result,
    "Operation completed successfully."
  );
});

// 2. TEST REJECTED PROMISE
test("Promise: should reject a Promise with an error", async () => {
  await assert.rejects(
    getFailedResult(),
    {
      message: "Operation failed."
    }
  );
});

// 3. TEST .THEN()
test("Promise: should execute the then() method", async () => {
  const result = await getSuccessfulResult().then(
    value => `${value} Then executed.`
  );

  assert.equal(
    result,
    "Operation completed successfully. Then executed."
  );
});

// 4. TEST .CATCH()
test("Promise: should handle errors using catch()", async () => {
  const result = await getFailedResult().catch(
    error => error.message
  );

  assert.equal(result, "Operation failed.");
});

// 5. TEST .FINALLY()
test("Promise: should execute finally() after successful completion", async () => {
  let finallyExecuted = false;

  const result = await getSuccessfulResult().finally(() => {
    finallyExecuted = true;
  });

  assert.equal(
    result,
    "Operation completed successfully."
  );

  assert.equal(finallyExecuted, true);
});

// 6. TEST FINALLY AFTER REJECTION
test("Promise: should execute finally() after a rejected Promise", async () => {
  let finallyExecuted = false;

  const result = await getFailedResult()
    .catch(error => error.message)
    .finally(() => {
      finallyExecuted = true;
    });

  assert.equal(result, "Operation failed.");
  assert.equal(finallyExecuted, true);
});

// 7. TEST ASYNC/AWAIT
test("Promise: should successfully execute an async function", async () => {
  const result = await getAsyncResult();

  assert.equal(result, "Async operation completed.");
});

// 8. TEST TRY/CATCH ERROR HANDLING
test("Promise: should catch errors using try/catch", async () => {
  let errorMessage = "";

  try {
    await getFailedResult();
  } catch (error) {
    errorMessage = error.message;
  }

  assert.equal(errorMessage, "Operation failed.");
});

// 9. TEST TRY/CATCH/FINALLY
test("Promise: should execute finally after catching an error", async () => {
  let errorCaught = false;
  let finallyExecuted = false;

  try {
    await getFailedResult();
  } catch (error) {
    errorCaught = true;

    assert.equal(
      error.message,
      "Operation failed."
    );
  } finally {
    finallyExecuted = true;
  }

  assert.equal(errorCaught, true);
  assert.equal(finallyExecuted, true);
});

// 10. TEST PROMISE CHAINING
test("Promise: should successfully execute a Promise chain", async () => {
  const result = await Promise.resolve(10)
    .then(value => value * 2)
    .then(value => value + 5);

  assert.equal(result, 25);
});
