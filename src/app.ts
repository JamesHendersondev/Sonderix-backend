import express, { Response, Request } from 'express';
import { logger, httpLogger } from '@/lib/logger';

const app = express();
app.use(httpLogger);

app.get('/', (req: Request, res: Response) => {
  res.send('Hello World');
});

export default app;
