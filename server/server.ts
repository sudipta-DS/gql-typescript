import {
  type Express,
  type Response,
  type Request,
  type NextFunction,
  json,
  urlencoded,
} from "express";
import { expressMiddleware } from "@as-integrations/express4";
import cors from "cors";
import http from "http";
import cookieSession from "cookie-session";
import {
  CLIENT_URL,
  NODE_ENV,
  PORT,
  SECRET_KEY_ONE,
  SECRET_KEY_TWO,
} from "./config.ts";
import log from "../utils/logger.ts";
import { ApolloServer } from "@apollo/server";
import { makeExecutableSchema } from "@graphql-tools/schema";
import { ApolloServerPluginDrainHttpServer } from "@apollo/server/plugin/drainHttpServer";
import { ApolloServerPluginLandingPageDisabled } from "@apollo/server/plugin/disabled";
import { ApolloServerPluginLandingPageLocalDefault } from "@apollo/server/plugin/landingPage/default";

const typeDefs = `#graphql
  type User{
    username: String!
  }

  type Query{
    user : User
  }
`;

const resolvers = {
  Query: {
    user() {
      return { username: "sudipta1234" };
    },
  },
};

export default class MonitorServer {
  private app: Express;
  private httpServer: http.Server;
  private server: ApolloServer;
  constructor(app: Express) {
    this.app = app;
    this.httpServer = new http.Server(app);
    const schema = makeExecutableSchema({ typeDefs, resolvers });
    this.server = new ApolloServer({
      schema,
      introspection: NODE_ENV !== "production",
      plugins: [
        ApolloServerPluginDrainHttpServer({ httpServer: this.httpServer }),
        NODE_ENV === "production"
          ? ApolloServerPluginLandingPageDisabled()
          : ApolloServerPluginLandingPageLocalDefault({ embed: true }),
      ],
    });
  }

  async start(): Promise<void> {
    await this.server.start();
    this.standardMiddleware(this.app);
    await this.startServer();
  }

  private graphqlRoute(app: Express): void {
    app.use(
      "/graphql",
      cors({
        origin: CLIENT_URL,
        credentials: true,
      }),
      json({ limit: "200mb" }),
      urlencoded({ extended: true, limit: "200mb" }),
      expressMiddleware(this.server, {
        context: async ({ req, res }: { req: Request; res: Response }) => {
          return { req, res };
        },
      })
    );
  }

  private healthRoute(app: Express): void {
    app.use("/health", (req: Request, res: Response) => {
      res.send("server is up and running.");
    });
  }

  private standardMiddleware(app: Express): void {
    app.set("trust proxy", 1);
    app.use((req: Request, res: Response, next: NextFunction) => {
      res.header("Cache-Control", "no-cache, no-store, must-revalidate");
      next();
    });
    app.use(
      cookieSession({
        name: "session",
        keys: [SECRET_KEY_ONE, SECRET_KEY_TWO],
        maxAge: 24 * 7 * 3600000,
        secure: NODE_ENV !== "development",
        ...(NODE_ENV !== "development" && {
          sameSite: "none",
        }),
      })
    );
    this.graphqlRoute(app);
    this.healthRoute(app);
  }
  private async startServer(): Promise<void> {
    try {
      const SERVER_PORT = +PORT || 8000;
      this.httpServer.listen(SERVER_PORT, () => {
        log.info(`SERVER STARTED AT PORT ${SERVER_PORT}`);
        log.info(
          `GraphQL server running on http://localhost:${SERVER_PORT}/graphql`
        );
      });
    } catch (error) {
      console.error(error);
    }
  }
}
