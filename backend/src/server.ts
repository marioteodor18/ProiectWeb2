import { env } from './config/env.js';
import { createApp } from './app.js';
import { startExpirationScheduler } from './modules/loyalty/scheduler.js';

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`Poiana Avrigului & Green Garden Loyalty API listening on port ${env.PORT}`);
  if (env.NODE_ENV !== 'test') {
    startExpirationScheduler();
  }
});
