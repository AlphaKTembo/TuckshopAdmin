import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, integer, decimal, timestamp, boolean, jsonb, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

// Enums
export const userRoleEnum = pgEnum('user_role', ['admin', 'shop_owner', 'agent', 'employee']);
export const transactionTypeEnum = pgEnum('transaction_type', ['sale', 'airtime', 'data', 'mobile_money']);
export const transactionStatusEnum = pgEnum('transaction_status', ['pending', 'completed', 'failed', 'refunded', 'partially_refunded']);
export const shiftStatusEnum = pgEnum('shift_status', ['open', 'closed']);
export const refundTypeEnum = pgEnum('refund_type', ['full', 'partial']);
export const loanStatusEnum = pgEnum('loan_status', ['pending', 'approved', 'disbursed', 'repaying', 'completed', 'defaulted']);
export const shopStatusEnum = pgEnum('shop_status', ['pending_kyc', 'active', 'suspended', 'inactive']);
export const paymentMethodEnum = pgEnum('payment_method', ['cash', 'mobile_money', 'card', 'credit']);
export const mobileOperatorEnum = pgEnum('mobile_operator', ['ecocash', 'onemoney', 'airtel_money', 'mtn_mobile_money']);
export const expenseTypeEnum = pgEnum('expense_type', ['rent', 'utilities', 'inventory', 'salaries', 'marketing', 'maintenance', 'transport', 'supplies', 'other']);
export const riskCohortEnum = pgEnum('risk_cohort', ['A', 'B', 'C', 'D']);
export const kycLevelEnum = pgEnum('kyc_level', ['basic', 'intermediate', 'advanced']);

// Users table
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  // Nullable: employees are created by a shop owner on the POS device
  // and have no email address of their own.
  email: text("email").unique(),
  password: text("password").notNull(),
  role: userRoleEnum("role").notNull().default('shop_owner'),
  firstName: text("first_name"),
  lastName: text("last_name"),
  phone: text("phone").unique(),
  activationCode: varchar("activation_code", { length: 16 }).unique(),
  // Employees belong to exactly one shop. Owners/agents/admins leave
  // this null — an owner's shop is resolved through shops.ownerId.
  // The foreign key is declared in SQL rather than here because users
  // and shops reference each other and Drizzle cannot infer the cycle.
  shopId: varchar("shop_id"),
  // bcrypt hash of the employee's till PIN. Owners authenticate with
  // phone + activation code and leave this null.
  pinHash: text("pin_hash"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});

// Businesses table (renamed from shops for clarity)
export const shops = pgTable("shops", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ownerId: varchar("owner_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text("name").notNull(),
  description: text("description"),
  address: text("address").notNull(),
  city: text("city").notNull(),
  country: text("country").notNull(),
  phone: text("phone"),
  status: shopStatusEnum("status").notNull().default('pending_kyc'),
  kycDocuments: jsonb("kyc_documents"),
  businessLicense: text("business_license"),
  taxId: text("tax_id"),
  kycLevel: kycLevelEnum("kyc_level").default('basic'),
  riskCohort: riskCohortEnum("risk_cohort"),
  riskScore: decimal("risk_score", { precision: 5, scale: 2 }),
  businessTenure: integer("business_tenure").default(0), // months in business
  commission: decimal("commission", { precision: 5, scale: 4 }).default('0.0250'), // 2.5% default
  creditLimit: decimal("credit_limit", { precision: 15, scale: 2 }).default('0.00'),
  currentDebt: decimal("current_debt", { precision: 15, scale: 2 }).default('0.00'),
  totalSales: decimal("total_sales", { precision: 15, scale: 2 }).default('0.00'),
  monthlyTarget: decimal("monthly_target", { precision: 15, scale: 2 }).default('10000.00'),
  createdByAgent: varchar("created_by_agent").references(() => users.id), // Track which agent created this shop
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});

// Transactions table
export const transactions = pgTable("transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shopId: varchar("shop_id").notNull().references(() => shops.id, { onDelete: 'cascade' }),
  type: transactionTypeEnum("type").notNull(),
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  commission: decimal("commission", { precision: 15, scale: 2 }).default('0.00'),
  paymentMethod: paymentMethodEnum("payment_method").notNull(),
  mobileOperator: mobileOperatorEnum("mobile_operator"),
  customerPhone: text("customer_phone"),
  customerId: varchar("customer_id"),
  reference: text("reference").unique(),
  description: text("description"),
  status: transactionStatusEnum("status").notNull().default('pending'),
  metadata: jsonb("metadata"),
  // Who rang the sale up. Null for rows written before cashier
  // attribution existed, and for non-POS transaction types.
  userId: varchar("user_id").references(() => users.id, { onDelete: 'set null' }),
  // The till session this sale belongs to. Drives cash-up variance.
  shiftId: varchar("shift_id").references(() => shifts.id, { onDelete: 'set null' }),
  // Cash handed over and change given back, recorded so a cash-up can
  // be reconciled against what actually went into the drawer.
  amountTendered: decimal("amount_tendered", { precision: 15, scale: 2 }),
  changeGiven: decimal("change_given", { precision: 15, scale: 2 }),
  // Running total of everything refunded against this sale. Kept on the
  // row so the POS can show remaining refundable value without joining.
  refundedAmount: decimal("refunded_amount", { precision: 15, scale: 2 }).default('0.00'),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  completedAt: timestamp("completed_at")
});

// Products table for inventory management
export const products = pgTable("products", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shopId: varchar("shop_id").notNull().references(() => shops.id, { onDelete: 'cascade' }),
  name: text("name").notNull(),
  description: text("description"),
  barcode: text("barcode"),
  category: text("category"),
  costPrice: decimal("cost_price", { precision: 10, scale: 2 }),
  sellingPrice: decimal("selling_price", { precision: 10, scale: 2 }).notNull(),
  stockQuantity: integer("stock_quantity").default(0),
  lowStockThreshold: integer("low_stock_threshold").default(10),
  // Bulk packs the merchant has enabled for this product. Stored as
  // JSON: [{ "label": "Case", "count": 24 }, { "label": "6-pack",
  // "count": 6 }]. 'Singles' (count=1) is implicit and always
  // available, so packs[] only holds *bulk* options.
  packs: jsonb("packs").default(sql`'[]'::jsonb`),
  imageUrl: text("image_url"), // HTTPS URL to product photo (from catalog / CSV)
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});


// ---- Shared product catalog (ShaSha master list) ----
//
// Agents / admins seed this via CSV. Merchants search it and tap
// "Add to my shop" which copies a row into their own products table.
// imageUrl is a public HTTPS URL (CDN, or /uploads/catalog/... served
// by this app). CSV cannot embed binary images — the image_url column
// is the standard way to ship photos with a catalog file.
export const catalogProducts = pgTable("catalog_products", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  barcode: text("barcode"),
  category: text("category"),
  costPrice: decimal("cost_price", { precision: 10, scale: 2 }),
  sellingPrice: decimal("selling_price", { precision: 10, scale: 2 }).notNull(),
  imageUrl: text("image_url"),
  packs: jsonb("packs").default(sql`'[]'::jsonb`),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull(),
});

// Sale items table for detailed transaction records
export const saleItems = pgTable("sale_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  transactionId: varchar("transaction_id").notNull().references(() => transactions.id, { onDelete: 'cascade' }),
  productId: varchar("product_id").references(() => products.id),
  productName: text("product_name").notNull(),
  quantity: integer("quantity").notNull(),
  unitPrice: decimal("unit_price", { precision: 10, scale: 2 }).notNull(),
  unitCost: decimal("unit_cost", { precision: 10, scale: 2 }), // For profit calculation
  totalPrice: decimal("total_price", { precision: 10, scale: 2 }).notNull(),
  totalCost: decimal("total_cost", { precision: 10, scale: 2 }), // For profit calculation
  createdAt: timestamp("created_at").default(sql`now()`).notNull()
});

// ---- Till sessions (shifts) ----
//
// A shift is opened when a cashier takes the till, with a counted
// opening float. Every sale and refund made while it is open points at
// it. On close the cashier counts the drawer; expectedCash is derived
// from the float plus cash sales minus cash refunds, and variance is
// what is missing or over. Totals are snapshotted at close so a
// historical cash-up never changes if old rows are edited.
export const shifts = pgTable("shifts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shopId: varchar("shop_id").notNull().references(() => shops.id, { onDelete: 'cascade' }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: shiftStatusEnum("status").notNull().default('open'),
  openingFloat: decimal("opening_float", { precision: 15, scale: 2 }).notNull().default('0.00'),
  openedAt: timestamp("opened_at").default(sql`now()`).notNull(),
  closedAt: timestamp("closed_at"),
  // Null until the shift is closed.
  countedCash: decimal("counted_cash", { precision: 15, scale: 2 }),
  expectedCash: decimal("expected_cash", { precision: 15, scale: 2 }),
  variance: decimal("variance", { precision: 15, scale: 2 }),
  // Snapshot of the session, taken at close.
  cashSales: decimal("cash_sales", { precision: 15, scale: 2 }).default('0.00'),
  cardSales: decimal("card_sales", { precision: 15, scale: 2 }).default('0.00'),
  mobileMoneySales: decimal("mobile_money_sales", { precision: 15, scale: 2 }).default('0.00'),
  creditSales: decimal("credit_sales", { precision: 15, scale: 2 }).default('0.00'),
  cashRefunds: decimal("cash_refunds", { precision: 15, scale: 2 }).default('0.00'),
  salesCount: integer("sales_count").default(0),
  refundCount: integer("refund_count").default(0),
  notes: text("notes"),
  // Set when an owner closes a shift a cashier left open.
  closedByUserId: varchar("closed_by_user_id").references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});

// ---- Refunds ----
//
// A refund always points at the original sale. Partial refunds carry
// line items so stock is restored accurately and the remaining
// refundable value can be computed. Refunds are never deletions: the
// original transaction keeps its amount and gains a refundedAmount.
export const refunds = pgTable("refunds", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shopId: varchar("shop_id").notNull().references(() => shops.id, { onDelete: 'cascade' }),
  transactionId: varchar("transaction_id").notNull().references(() => transactions.id, { onDelete: 'cascade' }),
  userId: varchar("user_id").references(() => users.id, { onDelete: 'set null' }),
  shiftId: varchar("shift_id").references(() => shifts.id, { onDelete: 'set null' }),
  type: refundTypeEnum("type").notNull(),
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  // Refunds are paid back the way the sale was taken unless the cashier
  // overrides it (e.g. cash refund on a card sale).
  paymentMethod: paymentMethodEnum("payment_method").notNull(),
  reason: text("reason").notNull(),
  reference: text("reference").unique(),
  // False when goods were not returned to sellable stock (damaged etc).
  restocked: boolean("restocked").notNull().default(true),
  createdAt: timestamp("created_at").default(sql`now()`).notNull()
});

export const refundItems = pgTable("refund_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  refundId: varchar("refund_id").notNull().references(() => refunds.id, { onDelete: 'cascade' }),
  saleItemId: varchar("sale_item_id").references(() => saleItems.id, { onDelete: 'set null' }),
  productId: varchar("product_id").references(() => products.id),
  productName: text("product_name").notNull(),
  quantity: integer("quantity").notNull(),
  unitPrice: decimal("unit_price", { precision: 10, scale: 2 }).notNull(),
  totalPrice: decimal("total_price", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").default(sql`now()`).notNull()
});

// Expenses table for business expense tracking
export const expenses = pgTable("expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shopId: varchar("shop_id").notNull().references(() => shops.id, { onDelete: 'cascade' }),
  category: expenseTypeEnum("category").notNull(),
  description: text("description").notNull(),
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  date: timestamp("date").default(sql`now()`).notNull(),
  receipt: text("receipt"), // URL or file path to receipt image
  notes: text("notes"),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});

// Loans table
export const loans = pgTable("loans", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shopId: varchar("shop_id").notNull().references(() => shops.id, { onDelete: 'cascade' }),
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  interestRate: decimal("interest_rate", { precision: 6, scale: 2 }).notNull(), // Annual percentage rate
  termDays: integer("term_days").notNull(), // Loan term in days
  status: loanStatusEnum("status").notNull().default('pending'),
  applicationDate: timestamp("application_date").default(sql`now()`).notNull(),
  approvalDate: timestamp("approval_date"),
  disbursementDate: timestamp("disbursement_date"),
  dueDate: timestamp("due_date"),
  repaidAmount: decimal("repaid_amount", { precision: 15, scale: 2 }).default('0.00'),
  totalAmount: decimal("total_amount", { precision: 15, scale: 2 }).notNull(), // Principal + interest
  riskScore: decimal("risk_score", { precision: 5, scale: 2 }),
  repaymentSource: text("repayment_source").default('auto_deduction'), // auto_deduction, manual
  cohortAtApplication: riskCohortEnum("cohort_at_application"),
  requestedAmount: decimal("requested_amount", { precision: 15, scale: 2 }).notNull(),
  approvedAmount: decimal("approved_amount", { precision: 15, scale: 2 }),
  rejectionReason: text("rejection_reason"),
  decisionFactors: jsonb("decision_factors"), // Store reasoning for decision
  salesLast14Days: decimal("sales_last_14_days", { precision: 15, scale: 2 }),
  salesLast30Days: decimal("sales_last_30_days", { precision: 15, scale: 2 }),
  purpose: text("purpose"),
  notes: text("notes"),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});

// Loan repayments table
export const loanRepayments = pgTable("loan_repayments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  loanId: varchar("loan_id").notNull().references(() => loans.id, { onDelete: 'cascade' }),
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  transactionId: varchar("transaction_id").references(() => transactions.id),
  repaymentDate: timestamp("repayment_date").default(sql`now()`).notNull(),
  method: text("method").notNull(), // auto_deduction, manual_payment
  reference: text("reference"),
  createdAt: timestamp("created_at").default(sql`now()`).notNull()
});

// Mobile money configurations
export const mobileMoneyConfigs = pgTable("mobile_money_configs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  operator: mobileOperatorEnum("operator").notNull().unique(),
  apiEndpoint: text("api_endpoint").notNull(),
  apiKey: text("api_key").notNull(),
  secretKey: text("secret_key").notNull(),
  commission: decimal("commission", { precision: 5, scale: 4 }).notNull(),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});

// System settings
export const systemSettings = pgTable("system_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  description: text("description"),
  category: text("category").default('general'),
  updatedBy: varchar("updated_by").references(() => users.id),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});

// Cohort policies for risk-based lending
export const cohortPolicies = pgTable("cohort_policies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  cohort: riskCohortEnum("cohort").notNull().unique(),
  name: text("name").notNull(), // "Prime", "Good", "Fair", "High Risk"
  description: text("description"),
  minRiskScore: decimal("min_risk_score", { precision: 5, scale: 2 }).notNull(),
  maxRiskScore: decimal("max_risk_score", { precision: 5, scale: 2 }).notNull(),
  approvalRate: decimal("approval_rate", { precision: 5, scale: 4 }).notNull(), // 0.0 to 1.0
  maxLoanMultiplier: decimal("max_loan_multiplier", { precision: 5, scale: 2 }).notNull(), // Multiple of revenue
  maxAbsoluteLoanLimit: decimal("max_absolute_loan_limit", { precision: 15, scale: 2 }),
  interestRateMin: decimal("interest_rate_min", { precision: 5, scale: 4 }).notNull(),
  interestRateMax: decimal("interest_rate_max", { precision: 5, scale: 4 }).notNull(),
  termDaysMin: integer("term_days_min").notNull(),
  termDaysMax: integer("term_days_max").notNull(),
  requiredKycLevel: kycLevelEnum("required_kyc_level").notNull(),
  minBusinessTenure: integer("min_business_tenure").default(0), // months
  requiresCollateral: boolean("requires_collateral").default(false),
  autoApprovalEnabled: boolean("auto_approval_enabled").default(false),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});

// Risk assessment logs for auditing
export const riskAssessments = pgTable("risk_assessments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shopId: varchar("shop_id").notNull().references(() => shops.id, { onDelete: 'cascade' }),
  loanId: varchar("loan_id").references(() => loans.id, { onDelete: 'cascade' }),
  riskScore: decimal("risk_score", { precision: 5, scale: 2 }).notNull(),
  cohortAssigned: riskCohortEnum("cohort_assigned").notNull(),
  factors: jsonb("factors").notNull(), // Detailed breakdown of score factors
  salesLast14Days: decimal("sales_last_14_days", { precision: 15, scale: 2 }),
  salesLast30Days: decimal("sales_last_30_days", { precision: 15, scale: 2 }),
  salesStability: decimal("sales_stability", { precision: 5, scale: 2 }),
  repaymentHistory: jsonb("repayment_history"), // Previous loan performance
  assessmentType: text("assessment_type").notNull(), // 'loan_application', 'periodic_review', 'manual_assessment'
  assessedBy: varchar("assessed_by").references(() => users.id),
  createdAt: timestamp("created_at").default(sql`now()`).notNull()
});

// Relations
export const usersRelations = relations(users, ({ many, one }) => ({
  shops: many(shops),
  // Set for employees only: the shop they were hired into.
  employerShop: one(shops, { fields: [users.shopId], references: [shops.id] }),
  shifts: many(shifts),
}));

export const shopsRelations = relations(shops, ({ one, many }) => ({
  owner: one(users, { fields: [shops.ownerId], references: [users.id] }),
  createdByAgent: one(users, { fields: [shops.createdByAgent], references: [users.id] }),
  transactions: many(transactions),
  products: many(products),
  loans: many(loans),
  expenses: many(expenses),
  employees: many(users),
  shifts: many(shifts),
  refunds: many(refunds),
}));


export const transactionsRelations = relations(transactions, ({ one, many }) => ({
  shop: one(shops, { fields: [transactions.shopId], references: [shops.id] }),
  saleItems: many(saleItems),
  repayment: one(loanRepayments, { fields: [transactions.id], references: [loanRepayments.transactionId] }),
  cashier: one(users, { fields: [transactions.userId], references: [users.id] }),
  shift: one(shifts, { fields: [transactions.shiftId], references: [shifts.id] }),
  refunds: many(refunds),
}));

export const shiftsRelations = relations(shifts, ({ one, many }) => ({
  shop: one(shops, { fields: [shifts.shopId], references: [shops.id] }),
  user: one(users, { fields: [shifts.userId], references: [users.id] }),
  transactions: many(transactions),
  refunds: many(refunds),
}));

export const refundsRelations = relations(refunds, ({ one, many }) => ({
  shop: one(shops, { fields: [refunds.shopId], references: [shops.id] }),
  transaction: one(transactions, { fields: [refunds.transactionId], references: [transactions.id] }),
  user: one(users, { fields: [refunds.userId], references: [users.id] }),
  shift: one(shifts, { fields: [refunds.shiftId], references: [shifts.id] }),
  items: many(refundItems),
}));

export const refundItemsRelations = relations(refundItems, ({ one }) => ({
  refund: one(refunds, { fields: [refundItems.refundId], references: [refunds.id] }),
  saleItem: one(saleItems, { fields: [refundItems.saleItemId], references: [saleItems.id] }),
  product: one(products, { fields: [refundItems.productId], references: [products.id] }),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  shop: one(shops, { fields: [products.shopId], references: [shops.id] }),
  saleItems: many(saleItems),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
  transaction: one(transactions, { fields: [saleItems.transactionId], references: [transactions.id] }),
  product: one(products, { fields: [saleItems.productId], references: [products.id] }),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  shop: one(shops, { fields: [expenses.shopId], references: [shops.id] }),
  createdByUser: one(users, { fields: [expenses.createdBy], references: [users.id] }),
}));

export const loansRelations = relations(loans, ({ one, many }) => ({
  shop: one(shops, { fields: [loans.shopId], references: [shops.id] }),
  repayments: many(loanRepayments),
}));

export const loanRepaymentsRelations = relations(loanRepayments, ({ one }) => ({
  loan: one(loans, { fields: [loanRepayments.loanId], references: [loans.id] }),
  transaction: one(transactions, { fields: [loanRepayments.transactionId], references: [transactions.id] }),
}));

// Market configuration for multi-country support
export const marketConfigs = pgTable("market_configs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  country: varchar("country", { length: 100 }).notNull().unique(),
  currency: varchar("currency", { length: 10 }).notNull(), // USD, ZWL, KES, etc.
  currencySymbol: varchar("currency_symbol", { length: 10 }).notNull(), // $, ZWL$, KSh, etc.
  isActive: boolean("is_active").default(true).notNull(),
  taxRate: decimal("tax_rate", { precision: 5, scale: 4 }).default("0.0000"), // VAT/Tax rate
  mobileMoneyProviders: text("mobile_money_providers").array(), // ["EcoCash", "OneMoney"]
  timeZone: varchar("time_zone", { length: 50 }).notNull().default("UTC"),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull(),
});

// Offline sync queue for mobile apps
export const syncQueue = pgTable("sync_queue", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shopId: varchar("shop_id").references(() => shops.id).notNull(),
  entityType: varchar("entity_type", { length: 50 }).notNull(), // 'transaction', 'product', 'customer'
  entityId: varchar("entity_id").notNull(),
  operation: varchar("operation", { length: 20 }).notNull(), // 'create', 'update', 'delete'
  data: jsonb("data").notNull(),
  status: varchar("status", { length: 20 }).default("pending").notNull(), // 'pending', 'synced', 'failed'
  retryCount: integer("retry_count").default(0).notNull(),
  lastAttempt: timestamp("last_attempt"),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull(),
});

export const syncQueueRelations = relations(syncQueue, ({ one }) => ({
  shop: one(shops, { fields: [syncQueue.shopId], references: [shops.id] }),
}));

export const cohortPoliciesRelations = relations(cohortPolicies, ({ many }) => ({
  riskAssessments: many(riskAssessments),
}));

export const riskAssessmentsRelations = relations(riskAssessments, ({ one }) => ({
  shop: one(shops, { fields: [riskAssessments.shopId], references: [shops.id] }),
  loan: one(loans, { fields: [riskAssessments.loanId], references: [loans.id] }),
  assessedByUser: one(users, { fields: [riskAssessments.assessedBy], references: [users.id] }),
  cohortPolicy: one(cohortPolicies, { fields: [riskAssessments.cohortAssigned], references: [cohortPolicies.cohort] }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true, updatedAt: true });
export const insertShopSchema = createInsertSchema(shops).omit({ id: true, createdAt: true, updatedAt: true });
export const insertTransactionSchema = createInsertSchema(transactions).omit({ id: true, createdAt: true });
// Bulk-pack helpers for products. We export the schema so the route
// layer can refine insertProductSchema with it.
export const productPackSchema = z.object({
  label: z.string().min(1).max(40),
  count: z.number().int().positive().max(10000),
});
export type ProductPack = z.infer<typeof productPackSchema>;

// Base schema generated by drizzle-zod treats jsonb as unknown. Refine
// the packs field so the route layer rejects malformed bulk-pack
// payloads (e.g. negative counts, missing labels) at the boundary.
export const insertProductSchema = createInsertSchema(products)
  .omit({ id: true, createdAt: true, updatedAt: true })
  .extend({
    packs: z.array(productPackSchema).max(20).optional(),
  });
export const insertCatalogProductSchema = createInsertSchema(catalogProducts)
  .omit({ id: true, createdAt: true, updatedAt: true })
  .extend({
    packs: z.array(productPackSchema).max(20).optional(),
  });
export const insertSaleItemSchema = createInsertSchema(saleItems).omit({ id: true, createdAt: true });
export const insertShiftSchema = createInsertSchema(shifts).omit({ id: true, createdAt: true, updatedAt: true });
export const insertRefundSchema = createInsertSchema(refunds).omit({ id: true, createdAt: true });
export const insertRefundItemSchema = createInsertSchema(refundItems).omit({ id: true, createdAt: true });
export const insertExpenseSchema = createInsertSchema(expenses).omit({ id: true, createdAt: true, updatedAt: true });
export const insertLoanSchema = createInsertSchema(loans).omit({ id: true, createdAt: true, updatedAt: true });
export const insertLoanRepaymentSchema = createInsertSchema(loanRepayments).omit({ id: true, createdAt: true });
export const insertMobileMoneyConfigSchema = createInsertSchema(mobileMoneyConfigs).omit({ id: true, createdAt: true, updatedAt: true });
export const insertSystemSettingSchema = createInsertSchema(systemSettings).omit({ id: true, createdAt: true, updatedAt: true });
export const insertMarketConfigSchema = createInsertSchema(marketConfigs).omit({ id: true, createdAt: true, updatedAt: true });
export const insertSyncQueueSchema = createInsertSchema(syncQueue).omit({ id: true, createdAt: true, updatedAt: true });
export const insertCohortPolicySchema = createInsertSchema(cohortPolicies).omit({ id: true, createdAt: true, updatedAt: true });
export const insertRiskAssessmentSchema = createInsertSchema(riskAssessments).omit({ id: true, createdAt: true });

// Types
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertShop = z.infer<typeof insertShopSchema>;
export type Shop = typeof shops.$inferSelect;
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;
export type Transaction = typeof transactions.$inferSelect;
export type InsertProduct = z.infer<typeof insertProductSchema>;
export type CatalogProduct = typeof catalogProducts.$inferSelect;
export type InsertCatalogProduct = z.infer<typeof insertCatalogProductSchema>;
export type Product = typeof products.$inferSelect;
export type InsertSaleItem = z.infer<typeof insertSaleItemSchema>;
export type SaleItem = typeof saleItems.$inferSelect;
export type InsertShift = z.infer<typeof insertShiftSchema>;
export type Shift = typeof shifts.$inferSelect;
export type InsertRefund = z.infer<typeof insertRefundSchema>;
export type Refund = typeof refunds.$inferSelect;
export type InsertRefundItem = z.infer<typeof insertRefundItemSchema>;
export type RefundItem = typeof refundItems.$inferSelect;
export type InsertExpense = z.infer<typeof insertExpenseSchema>;
export type Expense = typeof expenses.$inferSelect;
export type InsertLoan = z.infer<typeof insertLoanSchema>;
export type Loan = typeof loans.$inferSelect;
export type InsertLoanRepayment = z.infer<typeof insertLoanRepaymentSchema>;
export type LoanRepayment = typeof loanRepayments.$inferSelect;
export type InsertMobileMoneyConfig = z.infer<typeof insertMobileMoneyConfigSchema>;
export type MobileMoneyConfig = typeof mobileMoneyConfigs.$inferSelect;
export type InsertSystemSetting = z.infer<typeof insertSystemSettingSchema>;
export type SystemSetting = typeof systemSettings.$inferSelect;
export type InsertMarketConfig = z.infer<typeof insertMarketConfigSchema>;
export type MarketConfig = typeof marketConfigs.$inferSelect;
export type InsertSyncQueue = z.infer<typeof insertSyncQueueSchema>;
export type SyncQueue = typeof syncQueue.$inferSelect;
export type InsertCohortPolicy = z.infer<typeof insertCohortPolicySchema>;
export type CohortPolicy = typeof cohortPolicies.$inferSelect;
export type InsertRiskAssessment = z.infer<typeof insertRiskAssessmentSchema>;
export type RiskAssessment = typeof riskAssessments.$inferSelect;

// Customers table for rewards system
export const customers = pgTable("customers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  phone: text("phone").notNull().unique(),
  firstName: text("first_name"),
  lastName: text("last_name"),
  email: text("email"),
  totalPoints: integer("total_points").default(0),
  totalSpent: decimal("total_spent", { precision: 15, scale: 2 }).default('0.00'),
  joinedAt: timestamp("joined_at").default(sql`now()`).notNull(),
  lastPurchase: timestamp("last_purchase"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull()
});

// Rewards transactions table
export const rewardsTransactions = pgTable("rewards_transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  customerId: varchar("customer_id").notNull().references(() => customers.id, { onDelete: 'cascade' }),
  shopId: varchar("shop_id").notNull().references(() => shops.id, { onDelete: 'cascade' }),
  transactionId: varchar("transaction_id").references(() => transactions.id, { onDelete: 'cascade' }),
  pointsEarned: integer("points_earned").default(0),
  pointsRedeemed: integer("points_redeemed").default(0),
  purchaseAmount: decimal("purchase_amount", { precision: 15, scale: 2 }),
  description: text("description"),
  createdAt: timestamp("created_at").default(sql`now()`).notNull()
});

// Create schemas for validation
export const insertCustomerSchema = createInsertSchema(customers);
export const selectCustomerSchema = createSelectSchema(customers);
export const insertRewardsTransactionSchema = createInsertSchema(rewardsTransactions);
export const selectRewardsTransactionSchema = createSelectSchema(rewardsTransactions);

// Relations
export const customersRelations = relations(customers, ({ many }) => ({
  rewardsTransactions: many(rewardsTransactions),
}));

export const rewardsTransactionsRelations = relations(rewardsTransactions, ({ one }) => ({
  customer: one(customers, {
    fields: [rewardsTransactions.customerId],
    references: [customers.id],
  }),
  shop: one(shops, {
    fields: [rewardsTransactions.shopId],
    references: [shops.id],
  }),
  transaction: one(transactions, {
    fields: [rewardsTransactions.transactionId],
    references: [transactions.id],
  }),
}));

// Types
export type InsertCustomer = z.infer<typeof insertCustomerSchema>;
export type Customer = typeof customers.$inferSelect;
export type InsertRewardsTransaction = z.infer<typeof insertRewardsTransactionSchema>;
export type RewardsTransaction = typeof rewardsTransactions.$inferSelect;

// Additional schemas for auth
export const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

export type LoginRequest = z.infer<typeof loginSchema>;

// ----- Phone + activation-code auth (used by the mobile app) -----
//
// Merchants don't have usernames or passwords. They are created (by an
// agent/admin) with a phone number, and a short, persistent activation
// code is generated for them. On the device they enter phone + code to
// get a JWT. Codes are 8 alphanumeric chars formatted XXXX-XXXX; we
// also accept the unformatted form for resilience.

const PHONE_RE = /^\+?[0-9\s\-()]{6,20}$/;
const ACTIVATION_CODE_RE = /^[A-Z0-9]{4}-?[A-Z0-9]{4}$/;

export const requestCodeSchema = z.object({
  phone: z.string().regex(PHONE_RE, 'Enter a valid phone number'),
});

export const activateSchema = z.object({
  phone: z.string().regex(PHONE_RE, 'Enter a valid phone number'),
  code: z.string().regex(ACTIVATION_CODE_RE, 'Enter the 8-character activation code'),
});

export type RequestCodeRequest = z.infer<typeof requestCodeSchema>;
export type ActivateRequest = z.infer<typeof activateSchema>;

// ----- Employee (cashier) accounts and till PIN auth -----
//
// Employees never touch the activation-code flow. A shop owner creates
// them from the POS with a name and a till PIN; on the shared device
// the cashier picks their name from a list and types the PIN. PINs are
// 4-6 digits, which is weak on its own — so PIN auth is only ever
// accepted for role='employee' and is always scoped to one shop.

const PIN_RE = /^[0-9]{4,6}$/;

export const createEmployeeSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(60),
  lastName: z.string().max(60).optional(),
  phone: z.string().regex(PHONE_RE, 'Enter a valid phone number').optional(),
  pin: z.string().regex(PIN_RE, 'PIN must be 4 to 6 digits'),
});

export const updateEmployeeSchema = z.object({
  firstName: z.string().min(1).max(60).optional(),
  lastName: z.string().max(60).optional(),
  phone: z.string().regex(PHONE_RE, 'Enter a valid phone number').optional(),
  pin: z.string().regex(PIN_RE, 'PIN must be 4 to 6 digits').optional(),
  isActive: z.boolean().optional(),
});

export const employeePinLoginSchema = z.object({
  // The device already knows which shop it belongs to; we still require
  // it so a stolen employee id cannot be used against another shop.
  shopId: z.string().min(1),
  employeeId: z.string().min(1),
  pin: z.string().regex(PIN_RE, 'PIN must be 4 to 6 digits'),
});

export type CreateEmployeeRequest = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeRequest = z.infer<typeof updateEmployeeSchema>;
export type EmployeePinLoginRequest = z.infer<typeof employeePinLoginSchema>;

// ----- Shifts -----

export const openShiftSchema = z.object({
  // Client-generated so a shift opened offline keeps its identity.
  id: z.string().min(1).optional(),
  openingFloat: z.coerce.number().min(0).max(1_000_000),
  openedAt: z.string().datetime().optional(),
  notes: z.string().max(500).optional(),
});

export const closeShiftSchema = z.object({
  countedCash: z.coerce.number().min(0).max(1_000_000),
  closedAt: z.string().datetime().optional(),
  notes: z.string().max(500).optional(),
});

export type OpenShiftRequest = z.infer<typeof openShiftSchema>;
export type CloseShiftRequest = z.infer<typeof closeShiftSchema>;

// ----- Refunds -----

export const refundItemInputSchema = z.object({
  saleItemId: z.string().optional(),
  productId: z.string().optional(),
  productName: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPrice: z.coerce.number().min(0),
});

export const createRefundSchema = z.object({
  // Client-generated so a refund taken offline is idempotent on sync.
  id: z.string().min(1).optional(),
  transactionId: z.string().min(1),
  reason: z.string().min(1, 'A reason is required').max(500),
  paymentMethod: z.enum(['cash', 'mobile_money', 'card', 'credit']).optional(),
  restocked: z.boolean().optional(),
  shiftId: z.string().optional(),
  createdAt: z.string().datetime().optional(),
  // Omit items for a full refund; supply them for a partial one.
  items: z.array(refundItemInputSchema).min(1).optional(),
});

export type CreateRefundRequest = z.infer<typeof createRefundSchema>;

