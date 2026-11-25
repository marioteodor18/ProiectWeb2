import { env } from './config/env.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`Poiana Avrigului & Green Garden Loyalty API listening on port ${env.PORT}`);
});
