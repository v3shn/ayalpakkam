import { createApp } from './app.js';
import { runEscalation } from './checkins.js';
import { config } from './config.js';
import { openDatabase } from './db.js';
import { expireOffers } from './requests.js';
import { DEMO_LOGINS, seedDemo } from './seed.js';

const db = await openDatabase();

if (config.demo && !(await db.one('SELECT 1 FROM wards LIMIT 1'))) {
  await seedDemo(db);
  console.log('Added sample people to the empty database.');
}

const app = createApp(db, { demoLogins: config.demo ? DEMO_LOGINS : null });
const server = app.listen(config.port, (error) => {
  if (error) throw error;
  console.log(`API ready on http://localhost:${config.port}`);
});

let working = false;
async function everyMinute() {
  if (working) return;
  working = true;
  try {
    await runEscalation(db);
    await expireOffers(db);
  } catch (error) {
    console.error('Background check failed:', error);
  } finally {
    working = false;
  }
}
everyMinute();
const timer = setInterval(everyMinute, 60_000);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    clearInterval(timer);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    server.closeAllConnections();
  });
}
