export type Logger = {
  error(message: string, error?: unknown): void;
};

export const consoleLogger: Logger = {
  error(message, error) {
    if (error === undefined) {
      console.error(message);
      return;
    }

    console.error(message, error);
  },
};
