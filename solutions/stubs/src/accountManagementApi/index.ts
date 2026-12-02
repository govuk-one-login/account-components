import { paths } from "../utils/paths.js";
import type { FastifyInstance } from "fastify";

export const accountManagementApi = function (app: FastifyInstance) {
  app.delete(
    paths.accountManagementApi.deleteAccount,
    async function (request, reply) {
      if (!request.headers["x-adapi-accesstoken"]) {
        reply.status(401);
        reply.send();
        return reply;
      }

      reply.status(204);
      reply.send();
      return reply;
    },
  );
};
