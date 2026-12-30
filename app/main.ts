import * as log from "@std/log";
import * as path from "@std/path";

import { Hono } from "hono";
import { compress } from "hono/compress";

import config from "./src/config.ts";
import router from "./src/routes/mod.ts";
import { cors } from "./src/middlewares/cors.ts";

Deno.addSignalListener("SIGTERM", () => {
  log.info("Exiting App...");
  Deno.exit();
});

log.setup((() => {
  const logConfig: log.LogConfig = {
    handlers: {
      console: new log.ConsoleHandler("DEBUG"),
    },
    loggers: {
      default: {
        level: "DEBUG",
        handlers: ["console"],
      },
    },
  };

  if (config.app.LOG_FILE_PATH) {
    Deno.mkdirSync(path.dirname(config.app.LOG_FILE_PATH), { recursive: true });

    const fileHandler = new log.FileHandler("INFO", {
      formatter: log.formatters.jsonFormatter,
      filename: config.app.LOG_FILE_PATH,
    });

    // Ctrl+C 默认直接终止进程。通过 Deno.exit 触发 unload，让 FileHandler
    // 自己刷出剩余日志并关闭文件，同时保留 SIGINT 的退出码。
    Deno.addSignalListener("SIGINT", () => Deno.exit(130));
    // FIXME: k6 压测时日志长时间未写入的原因仍需确认。
    setInterval(() => fileHandler.flush(), 1000);

    logConfig.handlers!.file = fileHandler;
    logConfig.loggers!.default.handlers!.push("file");
  }

  return logConfig;
})());

const app = new Hono();

app.use(cors({
  origin: config.site.CORS_ORIGINS,
  allowHeaders: config.site.cloneCorsAllowedHeaders(),
  allowMethods: config.site.cloneCorsAllowedMethods(),
  credentials: true,
  privateNetwork: config.app.DEV,
}));
app.use(compress());

app.route("/", router);

Deno.serve({
  ...(config.site.PORT && { port: config.site.PORT }),
}, app.fetch);
