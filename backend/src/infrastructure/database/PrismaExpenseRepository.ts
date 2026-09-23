import { PrismaClient, Expense as PrismaExpense, Prisma } from "@prisma/client";
import { Expense } from "@domain/entities/Expense";
import { Money } from "@domain/value-objects/Money";
import {
  ExpenseFilters,
  ExpenseSummaryRow,
  IExpenseRepository,
  PaginatedResult,
} from "@domain/repositories/IExpenseRepository";

function toDomain(record: PrismaExpense): Expense {
  return Expense.reconstitute({
    id: record.id,
    description: record.description,
    amount: Money.fromCents(record.amountCents),
    category: record.category,
    status: record.status,
    notes: record.notes,
    requesterId: record.requesterId,
    approverId: record.approverId,
    paidAt: record.paidAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
}

const MAX_PAGE_SIZE = 100;

export class PrismaExpenseRepository implements IExpenseRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<Expense | null> {
    const record = await this.prisma.expense.findUnique({ where: { id } });
    return record ? toDomain(record) : null;
  }

  async save(expense: Expense): Promise<void> {
    const p = expense.toPersistence();
    await this.prisma.expense.create({
      data: {
        id: p.id,
        description: p.description,
        amountCents: p.amount.valueInCents,
        category: p.category,
        status: p.status,
        notes: p.notes,
        requesterId: p.requesterId,
        approverId: p.approverId,
        paidAt: p.paidAt,
      },
    });
  }

  async update(expense: Expense): Promise<void> {
    const p = expense.toPersistence();
    await this.prisma.expense.update({
      where: { id: p.id },
      data: {
        description: p.description,
        amountCents: p.amount.valueInCents,
        category: p.category,
        status: p.status,
        notes: p.notes,
        approverId: p.approverId,
        paidAt: p.paidAt,
      },
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.expense.delete({ where: { id } });
  }

  async list(filters: ExpenseFilters): Promise<PaginatedResult<Expense>> {
    const pageSize = Math.min(filters.pageSize, MAX_PAGE_SIZE);
    const page = Math.max(filters.page, 1);

    const where: Prisma.ExpenseWhereInput = {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.requesterId ? { requesterId: filters.requesterId } : {}),
      ...(filters.fromDate || filters.toDate
        ? { createdAt: { ...(filters.fromDate ? { gte: filters.fromDate } : {}), ...(filters.toDate ? { lte: filters.toDate } : {}) } }
        : {}),
    };

    const [records, total] = await this.prisma.$transaction([
      this.prisma.expense.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.expense.count({ where }),
    ]);

    return { items: records.map(toDomain), total, page, pageSize };
  }

  async summary(requesterId?: string): Promise<ExpenseSummaryRow[]> {
    const grouped = await this.prisma.expense.groupBy({
      by: ["category", "status"],
      where: requesterId ? { requesterId } : undefined,
      _sum: { amountCents: true },
      _count: { _all: true },
    });

    return grouped.map((g) => ({
      category: g.category,
      status: g.status,
      totalCents: g._sum.amountCents ?? 0,
      count: g._count._all,
    }));
  }
}
