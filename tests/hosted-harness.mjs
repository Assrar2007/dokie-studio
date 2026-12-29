import http from 'node:http';
import handler from '../server.mjs';
http.createServer(handler).listen(Number(process.env.PORT), '127.0.0.1', () => console.log('ready'));
