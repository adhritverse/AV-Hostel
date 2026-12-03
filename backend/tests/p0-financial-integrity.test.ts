import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import {
  withRequiredTransaction,
  setRequiredTransactionRunnerForTesting,
  TransactionRequiredError,
} from '../src/database/transaction';
import { PaymentService, PaymentOverpaymentError, InvalidPaymentStateError } from '../src/modules/finance/services/payment.service';
import { DepositService, InvalidDepositStateError } from '../src/modules/finance/services/deposit.service';
import { AuditService } from '../src/modules/audit/services/audit.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';

function makeOwnerContext(userId = new Types.ObjectId().toString()): UserAuthorizationContext {
  return {
    internalUserId: userId,
    clerkUserId: 'clerk_owner_test',
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: {
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      scopeType: 'property',
      scopeIds: [],
    },
    effectivePermissions: [],
  } as unknown as UserAuthorizationContext;
}

describe('P0 Financial & Lifecycle Integrity', () => {
  afterEach(() => {
    setRequiredTransactionRunnerForTesting(null);
  });

  it('withRequiredTransaction fails closed with TransactionRequiredError when DB is disconnected', async () => {
    await assert.rejects(
      async () => {
        await withRequiredTransaction(async () => 'should-not-run');
      },
      (err: unknown) => err instanceof TransactionRequiredError
    );
  });

  it('withRequiredTransaction propagates errors and rolls back', async () => {
    let rolledBack = false;
    setRequiredTransactionRunnerForTesting(async (op) => {
      try {
        return await op({} as any);
      } catch (err) {
        rolledBack = true;
        throw err;
      }
    });

    await assert.rejects(
      async () => {
        await withRequiredTransaction(async () => {
          throw new Error('Simulated audit persistence failure');
        });
      },
      { message: 'Simulated audit persistence failure' }
    );
    assert.equal(rolledBack, true);
  });

  it('PaymentService.verifyPayment rejects Student/Tenant role before transaction', async () => {
    const studentCtx = {
      ...makeOwnerContext(),
      activeRole: ROLE_KEYS.STUDENT_TENANT,
    } as unknown as UserAuthorizationContext;

    await assert.rejects(
      async () => {
        await PaymentService.verifyPayment(studentCtx, new Types.ObjectId().toString(), {
          action: 'verify',
        });
      },
      (err: Error) => err.name === 'UnauthorizedPaymentActionError'
    );
  });

  it('PaymentService.reversePayment rejects Student/Tenant role before transaction', async () => {
    const studentCtx = {
      ...makeOwnerContext(),
      activeRole: ROLE_KEYS.STUDENT_TENANT,
    } as unknown as UserAuthorizationContext;

    await assert.rejects(
      async () => {
        await PaymentService.reversePayment(studentCtx, new Types.ObjectId().toString(), {
          reversalReason: 'Duplicate',
        });
      },
      (err: Error) => err.name === 'UnauthorizedPaymentActionError'
    );
  });

  it('DepositService.recordSettlement rejects Student/Tenant role before transaction', async () => {
    const studentCtx = {
      ...makeOwnerContext(),
      activeRole: ROLE_KEYS.STUDENT_TENANT,
    } as unknown as UserAuthorizationContext;

    await assert.rejects(
      async () => {
        await DepositService.recordSettlement(studentCtx, new Types.ObjectId().toString(), {
          deductions: [],
          settlementNotes: 'Refund',
        });
      },
      (err: Error) => err.name === 'UnauthorizedDepositActionError'
    );
  });

  it('Concurrent payment verification simulation prevents double-crediting invoice balance', async () => {
    let invoiceBalance = 5000;
    let paymentStatus: 'submitted' | 'verified' = 'submitted';

    async function simulateVerify(amount: number) {
      return withRequiredTransaction(async () => {
        if (paymentStatus !== 'submitted') {
          throw new InvalidPaymentStateError('Payment already verified.');
        }
        if (amount > invoiceBalance) {
          throw new PaymentOverpaymentError('Exceeds balance.');
        }
        paymentStatus = 'verified';
        invoiceBalance -= amount;
        return invoiceBalance;
      });
    }

    setRequiredTransactionRunnerForTesting(async (op) => op({} as any));

    const results = await Promise.allSettled([simulateVerify(5000), simulateVerify(5000)]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(invoiceBalance, 0);
  });

  it('Duplicate deposit settlement simulation rejects second refund attempt', async () => {
    let depositStatus: 'held' | 'refunded' = 'held';

    async function simulateSettle() {
      return withRequiredTransaction(async () => {
        if (depositStatus !== 'held') {
          throw new InvalidDepositStateError('Deposit already settled.');
        }
        depositStatus = 'refunded';
        return depositStatus;
      });
    }

    setRequiredTransactionRunnerForTesting(async (op) => op({} as any));

    const first = await simulateSettle();
    assert.equal(first, 'refunded');
    await assert.rejects(() => simulateSettle(), InvalidDepositStateError);
  });

  it('AuditService.redactSensitiveData redacts sensitive financial and PII keys', () => {
    const redacted = AuditService.redactSensitiveData({
      amountMinor: 5000,
      bankDetailsForRefund: { accountNumber: '1234567890', ifscCode: 'SBIN0001234' },
      idProofNumber: 'ABCDE1234F',
    });

    assert.equal(redacted?.amountMinor, 5000);
    assert.equal(redacted?.bankDetailsForRefund, '[REDACTED]');
    assert.equal(redacted?.idProofNumber, '[REDACTED]');
  });

  it('InvoiceService and AgreementService audit action mappings are distinct and accurate', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const invoiceSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/modules/finance/services/invoice.service.ts'),
      'utf8'
    );
    const agreementSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/modules/tenants/services/agreement.service.ts'),
      'utf8'
    );

    assert.match(invoiceSrc, /action:\s*'INVOICE_CREATED'/);
    assert.match(invoiceSrc, /action:\s*'INVOICE_DRAFT_UPDATED'/);
    assert.match(invoiceSrc, /action:\s*'INVOICE_ISSUED'/);
    assert.match(invoiceSrc, /action:\s*'INVOICE_VOIDED'/);
    assert.match(agreementSrc, /action:\s*'AGREEMENT_CREATED'/);
    assert.match(agreementSrc, /action:\s*'AGREEMENT_UPDATED'/);
    assert.match(agreementSrc, /action:\s*'AGREEMENT_TERMINATED'/);
  });
});
