/** A promise with its settle functions, for a waiter keyed by path. */
export interface RelWait {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
}

export function relWait(): RelWait {
  let resolve: () => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
