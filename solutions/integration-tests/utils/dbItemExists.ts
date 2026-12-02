import { queryAllPages } from "./queryAllPages.js";

export const dbItemExists = async (
  query: Parameters<typeof queryAllPages>[0],
  predicate: (
    output: Awaited<ReturnType<typeof queryAllPages>>[number],
  ) => boolean,
  maxAttempts = 10,
  pollIntervalMs = 1000,
): Promise<true> => {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const items = await queryAllPages(query);

    const found = items.some((item) => {
      try {
        return predicate(item);
      } catch {
        return false;
      }
    });
    if (found) return true;

    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
  }

  throw new Error(
    `Item satisfying query ${JSON.stringify(query, null, 2)} not found.`,
  );
};
