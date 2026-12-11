import { createServer } from "node:http";
import { attachGameServer } from "./gateway.js";

const host = process.env.GAME_SERVER_HOST ?? "127.0.0.1";
const port = Number(process.env.GAME_SERVER_PORT ?? "3917");
const http = createServer((_request, response) => {
  response.writeHead(404).end();
});
attachGameServer(http, { clientOrigin: process.env.GAME_CLIENT_ORIGIN });
http.listen(port, host, () => console.log(`Duel Miner server · http://${host}:${port}`));
