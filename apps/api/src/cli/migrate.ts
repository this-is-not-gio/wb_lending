import { makeDataSource } from '../data-source';

(async () => {
  const ds = await makeDataSource().initialize();
  const ran = await ds.runMigrations({ transaction: 'each' });
  console.log(ran.length ? `Ran: ${ran.map((m) => m.name).join(', ')}` : 'No pending migrations');
  await ds.destroy();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
