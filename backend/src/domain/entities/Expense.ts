import { Money } from "@domain/value-objects/Money";
import { ExpenseNotEditableError, InvalidExpenseStatusTransitionError } from "@domain/errors/DomainErrors";

export type ExpenseCategory =
  | "FUEL"
  | "TOLL"
  | "MAINTENANCE"
  | "DRIVER_REIMBURSEMENT"
  | "INSURANCE"
  | "SALARY"
  | "ADMINISTRATIVE"
  | "OTHER";

export type ExpenseStatus = "PENDING" | "APPROVED" | "REJECTED" | "PAID";

export interface ExpenseProps {
  id: string;
  description: string;
  amount: Money;
  category: ExpenseCategory;
  status: ExpenseStatus;
  notes: string | null;
  requesterId: string;
  approverId: string | null;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Transicoes de status permitidas — qualquer outra combinacao e rejeitada. */
const ALLOWED_TRANSITIONS: Record<ExpenseStatus, ExpenseStatus[]> = {
  PENDING: ["APPROVED", "REJECTED"],
  APPROVED: ["PAID", "REJECTED"],
  REJECTED: [],
  PAID: [],
};

export class Expense {
  private props: ExpenseProps;

  private constructor(props: ExpenseProps) {
    this.props = props;
  }

  static create(props: Omit<ExpenseProps, "status" | "approverId" | "paidAt">): Expense {
    return new Expense({ ...props, status: "PENDING", approverId: null, paidAt: null });
  }

  static reconstitute(props: ExpenseProps): Expense {
    return new Expense(props);
  }

  get id() { return this.props.id; }
  get description() { return this.props.description; }
  get amount() { return this.props.amount; }
  get category() { return this.props.category; }
  get status() { return this.props.status; }
  get notes() { return this.props.notes; }
  get requesterId() { return this.props.requesterId; }
  get approverId() { return this.props.approverId; }
  get paidAt() { return this.props.paidAt; }
  get createdAt() { return this.props.createdAt; }
  get updatedAt() { return this.props.updatedAt; }

  /** Regra de negocio: so pode editar/remover enquanto ainda esta PENDING. */
  assertEditable(): void {
    if (this.props.status !== "PENDING") throw new ExpenseNotEditableError();
  }

  transitionTo(newStatus: ExpenseStatus, approverId: string, now: Date = new Date()): void {
    const allowed = ALLOWED_TRANSITIONS[this.props.status];
    if (!allowed.includes(newStatus)) {
      throw new InvalidExpenseStatusTransitionError(this.props.status, newStatus);
    }
    this.props.status = newStatus;
    this.props.approverId = approverId;
    this.props.updatedAt = now;
    if (newStatus === "PAID") this.props.paidAt = now;
  }

  toPersistence(): ExpenseProps {
    return { ...this.props };
  }

  toPublic() {
    return {
      id: this.props.id,
      description: this.props.description,
      amountCents: this.props.amount.valueInCents,
      amountFormatted: this.props.amount.format(),
      category: this.props.category,
      status: this.props.status,
      notes: this.props.notes,
      requesterId: this.props.requesterId,
      approverId: this.props.approverId,
      paidAt: this.props.paidAt,
      createdAt: this.props.createdAt,
      updatedAt: this.props.updatedAt,
    };
  }
}
