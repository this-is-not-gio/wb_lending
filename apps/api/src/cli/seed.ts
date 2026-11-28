import {
  Applicant, ApplicationService, BureauSimulator, DecisioningService, seed, seedDemoCases,
} from '@wb-lending/base';
import { makeDataSource } from '../data-source';

(async () => {
  const ds = await makeDataSource().initialize();
  await seed(ds);
  // Demo cases are decided with the bureau in NORMAL mode regardless of BUREAU_MODE.
  const bureau = new BureauSimulator(
    async (id) => (await ds.getRepository(Applicant).findOneByOrFail({ id })).bureauFile,
    undefined,
    'NORMAL',
  );
  await seedDemoCases(ds, new ApplicationService(ds, new DecisioningService(ds, bureau)));
  console.log('Seeded staff, products, applicants and demo cases');
  await ds.destroy();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
