import {
  Applicant, ApplicationService, BureauSimulator, DecisioningService, manilaDate, ReviewService, SEED, seed, seedCollections, seedCommitteeDemoCase, seedDemoCases,
  seedEdwinContacts, seedLornaPromise, seedTeresaRestructureRequest, CallRecorder,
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
  const applications = new ApplicationService(ds, new DecisioningService(ds, bureau, new CallRecorder(ds)));
  await seedDemoCases(ds, applications);
  await seedCommitteeDemoCase(ds, applications, new ReviewService(ds, applications), bureau);
  const today = manilaDate(new Date());
  await seedCollections(ds, today, SEED.staff.marco);
  await seedEdwinContacts(ds, today, SEED.staff.jun);
  await seedLornaPromise(ds, today, SEED.staff.jun);
  await seedTeresaRestructureRequest(ds, SEED.staff.jun);
  console.log('Seeded staff, products, applicants, demo cases, committee case, delinquent loans, contacts, promise and restructure request');
  await ds.destroy();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
