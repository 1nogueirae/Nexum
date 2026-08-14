import {
  createPayment,
  payOffLoan,
  deletePayment,
} from '../payments'

function assertEqual<T>(actual: T, expected: T, message?: string) {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed: expected ${String(expected)}, got ${String(actual)}${message ? ` (${message})` : ''}`,
    )
  }
}

export async function runPaymentsValidationTests() {
  // Mock SQLiteDatabase instance for input validation testing
  const mockDb = {
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    runAsync: async () => ({ changes: 0 }),
    withTransactionAsync: async (cb: () => Promise<void>) => await cb(),
  } as unknown as Parameters<typeof createPayment>[0]

  // Test RN06 / invalid amount validation
  const invalidAmountRes1 = await createPayment(mockDb, {
    loanId: 'loan-1',
    amountInCents: 0,
    date: '2026-08-13',
  })
  assertEqual(invalidAmountRes1.success, false)
  if (!invalidAmountRes1.success) {
    assertEqual(invalidAmountRes1.reason, 'invalid_amount')
  }

  const invalidAmountRes2 = await createPayment(mockDb, {
    loanId: 'loan-1',
    amountInCents: -500,
    date: '2026-08-13',
  })
  assertEqual(invalidAmountRes2.success, false)
  if (!invalidAmountRes2.success) {
    assertEqual(invalidAmountRes2.reason, 'invalid_amount')
  }

  const invalidAmountRes3 = await createPayment(mockDb, {
    loanId: 'loan-1',
    amountInCents: 15.5,
    date: '2026-08-13',
  })
  assertEqual(invalidAmountRes3.success, false)
  if (!invalidAmountRes3.success) {
    assertEqual(invalidAmountRes3.reason, 'invalid_amount')
  }

  // Test invalid loanId
  const invalidLoanRes = await createPayment(mockDb, {
    loanId: '',
    amountInCents: 1000,
    date: '2026-08-13',
  })
  assertEqual(invalidLoanRes.success, false)
  if (!invalidLoanRes.success) {
    assertEqual(invalidLoanRes.reason, 'loan_not_found')
  }

  // Test invalid date
  const mockDbWithLoan = {
    getFirstAsync: async (query: string) => {
      if (query.includes('FROM loans')) {
        return {
          id: 'loan-1',
          person_id: 'person-1',
          amount_in_cents: 10000,
          description: null,
          date: '2026-08-01',
          status: 'active',
          created_at: '2026-08-01T00:00:00Z',
          updated_at: '2026-08-01T00:00:00Z',
        }
      }
      if (query.includes('SUM(amount_in_cents)')) {
        return { total_paid: 0 }
      }
      return null
    },
    getAllAsync: async () => [],
    runAsync: async () => ({ changes: 1 }),
    withTransactionAsync: async (cb: () => Promise<void>) => await cb(),
  } as unknown as Parameters<typeof createPayment>[0]

  const invalidDateRes = await createPayment(mockDbWithLoan, {
    loanId: 'loan-1',
    amountInCents: 1000,
    date: '   ',
  })
  assertEqual(invalidDateRes.success, false)
  if (!invalidDateRes.success) {
    assertEqual(invalidDateRes.reason, 'invalid_date')
  }

  // Test RN07 / RF18: amount exceeds balance
  const exceedsBalanceRes = await createPayment(mockDbWithLoan, {
    loanId: 'loan-1',
    amountInCents: 15000, // 150.00 exceeds 100.00 balance
    date: '2026-08-13',
  })
  assertEqual(exceedsBalanceRes.success, false)
  if (!exceedsBalanceRes.success) {
    assertEqual(exceedsBalanceRes.reason, 'amount_exceeds_balance')
  }

  // Test successful payment creation (RF15)
  const validPaymentRes = await createPayment(mockDbWithLoan, {
    loanId: 'loan-1',
    amountInCents: 3000,
    date: '2026-08-13',
    note: '  Pix  ',
  })
  assertEqual(validPaymentRes.success, true)
  if (validPaymentRes.success) {
    assertEqual(validPaymentRes.payment.loanId, 'loan-1')
    assertEqual(validPaymentRes.payment.amountInCents, 3000)
    assertEqual(validPaymentRes.payment.note, 'Pix')
  }

  // Test payOffLoan when already paid
  const mockDbWithPaidLoan = {
    getFirstAsync: async (query: string) => {
      if (query.includes('FROM loans')) {
        return {
          id: 'loan-1',
          person_id: 'person-1',
          amount_in_cents: 10000,
          description: null,
          date: '2026-08-01',
          status: 'paid',
          created_at: '2026-08-01T00:00:00Z',
          updated_at: '2026-08-01T00:00:00Z',
        }
      }
      if (query.includes('SUM(amount_in_cents)')) {
        return { total_paid: 10000 }
      }
      return null
    },
    getAllAsync: async () => [],
    runAsync: async () => ({ changes: 1 }),
    withTransactionAsync: async (cb: () => Promise<void>) => await cb(),
  } as unknown as Parameters<typeof createPayment>[0]

  const payOffAlreadyPaidRes = await payOffLoan(mockDbWithPaidLoan, {
    loanId: 'loan-1',
    date: '2026-08-13',
  })
  assertEqual(payOffAlreadyPaidRes.success, false)
  if (!payOffAlreadyPaidRes.success) {
    assertEqual(payOffAlreadyPaidRes.reason, 'loan_already_paid')
  }

  // Test deletePayment when payment not found
  const deleteNotFoundRes = await deletePayment(mockDb, 'non-existent-id')
  assertEqual(deleteNotFoundRes.success, false)
  if (!deleteNotFoundRes.success) {
    assertEqual(deleteNotFoundRes.reason, 'payment_not_found')
  }
}

runPaymentsValidationTests()
