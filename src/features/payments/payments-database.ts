import type { SQLiteDatabase } from 'expo-sqlite'

import { TABLE_NAMES, type PaymentRow } from '../../database/schema'
import type { Payment } from './payments'

export function mapPaymentRow(row: PaymentRow): Payment {
  return {
    id: row.id,
    loanId: row.loan_id,
    amountInCents: row.amount_in_cents,
    date: row.date,
    note: row.note,
    createdAt: row.created_at,
  }
}

export async function findPaymentById(
  database: SQLiteDatabase,
  id: string,
): Promise<Payment | null> {
  const row = await database.getFirstAsync<PaymentRow>(
    `SELECT * FROM ${TABLE_NAMES.payments} WHERE id = ?`,
    [id],
  )

  return row ? mapPaymentRow(row) : null
}

export async function listPaymentRowsByLoanId(
  database: SQLiteDatabase,
  loanId: string,
): Promise<Payment[]> {
  const rows = await database.getAllAsync<PaymentRow>(
    `SELECT * FROM ${TABLE_NAMES.payments} WHERE loan_id = ? ORDER BY date DESC, created_at DESC`,
    [loanId],
  )

  return rows.map(mapPaymentRow)
}

export async function insertPaymentRow(
  database: SQLiteDatabase,
  payment: Payment,
): Promise<boolean> {
  const result = await database.runAsync(
    `INSERT INTO ${TABLE_NAMES.payments} (id, loan_id, amount_in_cents, date, note, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      payment.id,
      payment.loanId,
      payment.amountInCents,
      payment.date,
      payment.note,
      payment.createdAt,
    ],
  )

  return result.changes > 0
}

export async function deletePaymentRow(
  database: SQLiteDatabase,
  id: string,
): Promise<boolean> {
  const result = await database.runAsync(
    `DELETE FROM ${TABLE_NAMES.payments} WHERE id = ?`,
    [id],
  )

  return result.changes > 0
}
