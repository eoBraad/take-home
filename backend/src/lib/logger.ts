export const loggerConfig = {
  level: process.env.LOG_LEVEL || 'info',
  serializers: {
    req(request: { method: string; url: string }) {
      return {
        method: request.method,
        url: request.url,
      };
    },
  },
};
