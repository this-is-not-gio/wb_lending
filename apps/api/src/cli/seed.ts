import {
  Applicant, ApplicationService, BureauSimulator, DecisioningService, manilaDate, SEED, seed, seedCollections, seedDemoCases,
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
  await seedCollections(ds, manilaDate(new Date()), SEED.staff.marco);
  console.log('Seeded staff, products, applicants, demo cases and delinquent loans');
  await ds.destroy();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
