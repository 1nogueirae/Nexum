import * as Crypto from 'expo-crypto'
import type { SQLiteDatabase } from 'expo-sqlite'

import {
  findLoanById,
  getLoanTotalPayments,
  syncLoanStatusRow,
} from '../loans/loans-database'
import {
  deletePaymentRow,
  findPaymentById,
  insertPaymentRow,
  listPaymentRowsByLoanId,
} from './payments-database'

export interface Payment {
  id: string
  loanId: string
  amountInCents: number
  date: string
  note: string | null
  createdAt: string
}

export interface CreatePaymentInput {
  loanId: string
  amountInCents: number
  date: string
  note?: string | null
}

export type CreatePaymentResult =
  | { success: true; payment: Payment }
  | { success: false; reason: 'loan_not_found' }
  | { success: false; reason: 'invalid_amount' }
  | { success: false; reason: 'invalid_date' }
  | { success: false; reason: 'amount_exceeds_balance' }

export interface PayOffLoanInput {
  loanId: string
  date: string
  note?: string | null
}

export type PayOffLoanResult =
  | { success: true; payment: Payment }
  | { success: false; reason: 'loan_not_found' }
  | { success: false; reason: 'loan_already_paid' }
  | { success: false; reason: 'invalid_date' }

export interface DeletePaymentInput {
  id: string
}

export type DeletePaymentResult =
  | { success: true; payment: Payment }
  | { success: false; reason: 'payment_not_found' }

export async function findPayment(
  database: SQLiteDatabase,
  id: string,
): Promise<Payment | null> {
  return findPaymentById(database, id)
}

export async function listPaymentsByLoan(
  database: SQLiteDatabase,
  loanId: string,
): Promise<Payment[]> {
  return listPaymentRowsByLoanId(database, loanId)
}

export async function createPayment(
  database: SQLiteDatabase,
  input: CreatePaymentInput,
): Promise<CreatePaymentResult> {
  if (!input.loanId || !input.loanId.trim()) {
    return { success: false, reason: 'loan_not_found' }
  }

  const loanId = input.loanId.trim()
  const loan = await findLoanById(database, loanId)
  if (!loan) {
    return { success: false, reason: 'loan_not_found' }
  }

  if (!Number.isInteger(input.amountInCents) || input.amountInCents <= 0) {
    return { success: false, reason: 'invalid_amount' }
  }

  if (typeof input.date !== 'string' || !input.date.trim()) {
    return { success: false, reason: 'invalid_date' }
  }

  const totalPaidInCents = await getLoanTotalPayments(database, loanId)
  const outstandingBalanceInCents = loan.amountInCents - totalPaidInCents

  if (input.amountInCents > outstandingBalanceInCents) {
    return { success: false, reason: 'amount_exceeds_balance' }
  }

  const timestamp = new Date().toISOString()
  const payment: Payment = {
    id: Crypto.randomUUID(),
    loanId,
    amountInCents: input.amountInCents,
    date: input.date.trim(),
    note: input.note?.trim() || null,
    createdAt: timestamp,
  }

  await database.withTransactionAsync(async () => {
    const inserted = await insertPaymentRow(database, payment)
    if (!inserted) {
      throw new Error('Failed to insert payment')
    }
    await syncLoanStatusRow(database, loanId)
  })

  return { success: true, payment }
}

export async function payOffLoan(
  database: SQLiteDatabase,
  input: PayOffLoanInput,
): Promise<PayOffLoanResult> {
  if (!input.loanId || !input.loanId.trim()) {
    return { success: false, reason: 'loan_not_found' }
  }

  const loanId = input.loanId.trim()
  const loan = await findLoanById(database, loanId)
  if (!loan) {
    return { success: false, reason: 'loan_not_found' }
  }

  if (typeof input.date !== 'string' || !input.date.trim()) {
    return { success: false, reason: 'invalid_date' }
  }

  const totalPaidInCents = await getLoanTotalPayments(database, loanId)
  const outstandingBalanceInCents = loan.amountInCents - totalPaidInCents

  if (outstandingBalanceInCents <= 0) {
    return { success: false, reason: 'loan_already_paid' }
  }

  const timestamp = new Date().toISOString()
  const payment: Payment = {
    id: Crypto.randomUUID(),
    loanId,
    amountInCents: outstandingBalanceInCents,
    date: input.date.trim(),
    note: input.note?.trim() || null,
    createdAt: timestamp,
  }

  await database.withTransactionAsync(async () => {
    const inserted = await insertPaymentRow(database, payment)
    if (!inserted) {
      throw new Error('Failed to insert payment')
    }
    await syncLoanStatusRow(database, loanId)
  })

  return { success: true, payment }
}

export async function deletePayment(
  database: SQLiteDatabase,
  inputOrId: DeletePaymentInput | string,
): Promise<DeletePaymentResult> {
  const id = typeof inputOrId === 'string' ? inputOrId : inputOrId.id

  const payment = await findPaymentById(database, id)
  if (!payment) {
    return { success: false, reason: 'payment_not_found' }
  }

  await database.withTransactionAsync(async () => {
    const deleted = await deletePaymentRow(database, id)
    if (!deleted) {
      throw new Error('Failed to delete payment')
    }
    await syncLoanStatusRow(database, payment.loanId)
  })

  return { success: true, payment }
}
