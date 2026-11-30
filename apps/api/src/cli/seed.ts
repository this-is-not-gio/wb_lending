import {
  Applicant, ApplicationService, CommitteeService, BureauSimulator, DecisioningService, manilaDate, ReviewService, SEED, seed, seedCollections, seedCommitteeDemoCase, seedDemoCases, seedHomeLoanCases,
  seedEdwinContacts, seedIntakeDemo, seedLornaPromise, seedTeresaRestructureRequest, CallRecorder, CircuitBreaker, ScreeningService,
  ScreeningSimulator,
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
  // Screening likewise runs NORMAL regardless of AML_SCREENING_MODE, so seeded outcomes never depend on the shell.
  const screener = new ScreeningSimulator(
    async (id) => (await ds.getRepository(Applicant).findOneByOrFail({ id })).sanctionsMatch,
    undefined,
    'NORMAL',
  );
  const recorder = new CallRecorder(ds);
  const screening = new ScreeningService(screener, new CircuitBreaker(), recorder);
  const applications = new ApplicationService(ds, new DecisioningService(ds, bureau, recorder, screening));
  await seedDemoCases(ds, applications);
  const review = new ReviewService(ds, applications);
  await seedCommitteeDemoCase(ds, applications, review, bureau);
  await seedHomeLoanCases(ds, applications, review, new CommitteeService(ds, applications));
  const today = manilaDate(new Date());
  await seedCollections(ds, today, SEED.staff.marco);
  await seedEdwinContacts(ds, today, SEED.staff.jun);
  await seedLornaPromise(ds, today, SEED.staff.jun);
  await seedTeresaRestructureRequest(ds, SEED.staff.jun);
  await seedIntakeDemo(ds);
  console.log('Seeded staff, products, applicants, demo cases, committee case, home loan cases, delinquent loans, contacts, promise, restructure request and intake demo draft');
  await ds.destroy();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
