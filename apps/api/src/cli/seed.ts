import { seed } from '@wb-lending/base';
import { makeDataSource } from '../data-source';

(async () => {
  const ds = await makeDataSource().initialize();
  await seed(ds);
  console.log('Seeded staff, products and applicants');
  await ds.destroy();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
