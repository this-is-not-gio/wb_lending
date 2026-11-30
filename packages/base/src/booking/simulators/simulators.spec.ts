import { ServiceUnavailableError } from '@wb-lending/contracts';
import { callWithTimeout, CoreBankingSimulator, DisbursementSimulator } from './simulators';

const schedule = [{ number: 1, dueDate: '2026-12-28', principalCentavos: 100, interestCentavos: 1, totalCentavos: 101 }];

describe('core-banking-simulator', () => {
  const prev = process.env.CORE_TIMEOUT_MS;
  afterEach(() => {
    if (prev === undefined) delete process.env.CORE_TIMEOUT_MS;
    else process.env.CORE_TIMEOUT_MS = prev;
  });

  it('Same account on repeat', async () => {
    const core = new CoreBankingSimulator('NORMAL');
    const req = { applicationRef: 'APP-00007', principalCentavos: 100, schedule };
    const a = await core.openAccount(req);
    const b = await core.openAccount(req);
    expect(a.accountNumber).toBe('LN-00007');
    expect(b).toEqual(a);
  });

  it('Same payout on repeat', async () => {
    const d = new DisbursementSimulator('NORMAL');
    const a = await d.pay({ loanAccountNumber: 'LN-00007', netAmountCentavos: 98 });
    const b = await d.pay({ loanAccountNumber: 'LN-00007', netAmountCentavos: 98 });
    expect(a.reference).toBe('DSB-00007');
    expect(b).toEqual(a);
    expect(d.payoutCount).toBe(1);
  });

  it('OUTAGE fails at once', async () => {
    const core = new CoreBankingSimulator('OUTAGE');
    await expect(core.openAccount({ applicationRef: 'APP-1', principalCentavos: 1, schedule })).rejects.toBeInstanceOf(
      ServiceUnavailableError,
    );
  });

  it('Failures carry their kind', async () => {
    const out = await new CoreBankingSimulator('OUTAGE')
      .openAccount({ applicationRef: 'APP-1', principalCentavos: 1, schedule }).catch((e) => e);
    expect(out.kind).toBe('OUTAGE');
    process.env.CORE_TIMEOUT_MS = '100';
    const slow = new CoreBankingSimulator('TIMEOUT');
    const timed = await callWithTimeout('Core banking', () => slow.openAccount({ applicationRef: 'APP-1', principalCentavos: 1, schedule })).catch((e) => e);
    expect(timed.kind).toBe('TIMEOUT');
  });

  it('Timeout is bounded', async () => {
    process.env.CORE_TIMEOUT_MS = '300';
    const core = new CoreBankingSimulator('TIMEOUT');
    const started = Date.now();
    await expect(
      callWithTimeout('Core banking', () => core.openAccount({ applicationRef: 'APP-1', principalCentavos: 1, schedule })),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
    const took = Date.now() - started;
    expect(took).toBeGreaterThanOrEqual(290);
    expect(took).toBeLessThan(800);
  });
});

describe('core-banking-simulator restructure account', () => {
  const req = { accountNumber: 'LN-90001', restructureRef: 'rs-1', schedule };

  it('Same restructure on repeat', async () => {
    const core = new CoreBankingSimulator('NORMAL');
    const a = await core.restructureAccount(req);
    const b = await core.restructureAccount(req);
    expect(b).toEqual(a);
    expect(a.confirmation).toBe('RS-rs-1');
    expect(core.restructureCount).toBe(1);
    await core.restructureAccount({ ...req, restructureRef: 'rs-2' });
    expect(core.restructureCount).toBe(2);
  });

  it('Outage applies and records nothing', async () => {
    const core = new CoreBankingSimulator('OUTAGE');
    await expect(core.restructureAccount(req)).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(core.restructureCount).toBe(0);
    core.setMode('NORMAL');
    await core.restructureAccount(req);
    expect(core.restructureCount).toBe(1);
  });
});
