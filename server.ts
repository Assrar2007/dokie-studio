import { server } from './server.mjs';

const port = Number(process.env.PORT || 3000);
server.listen(port);
