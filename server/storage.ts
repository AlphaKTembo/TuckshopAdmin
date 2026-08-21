import {
  users, shops, transactions, products, catalogProducts, saleItems, loans, loanRepayments,
  mobileMoneyConfigs, systemSettings, expenses, cohortPolicies, riskAssessments,
  customers, rewardsTransactions, shifts, refunds, refundItems,
  type Shift, type InsertShift, type Refund, type InsertRefund,
  type RefundItem, type InsertRefundItem,
  type User, type InsertUser, type Shop, type InsertShop,
  type Transaction, type InsertTransaction, type Product, type InsertProduct,
  type CatalogProduct, type InsertCatalogProduct,
  type SaleItem, type InsertSaleItem, type Loan, type InsertLoan,
  type LoanRepayment, type InsertLoanRepayment, type MobileMoneyConfig,
  type InsertMobileMoneyConfig, type SystemSetting, type InsertSystemSetting,
  type Expense, type InsertExpense, type CohortPolicy, type InsertCohortPolicy,
  type RiskAssessment, type InsertRiskAssessment, type Customer, type InsertCustomer,
  type RewardsTransaction, type InsertRewardsTransaction
} from "@shared/schema";
import { db, pool } from "./db";
import { eq, desc, and, gte, lte, sum, count, avg, sql, or, like, asc, inArray } from "drizzle-orm";

export interface IStorage {
  // User management
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByPhone(phone: string): Promise<User | undefined>;
  getUserByActivationCode(code: string): Promise<User | undefined>;
  setUserActivationCode(userId: string, code: string): Promise<User>;
  getAllUsers(page?: number, limit?: number): Promise<{ users: User[], total: number }>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<InsertUser>): Promise<User>;

  // Shop management
  getShop(id: string): Promise<Shop | undefined>;
  getShopsByOwner(ownerId: string): Promise<Shop[]>;
  getAllShops(page?: number, limit?: number): Promise<{ shops: Shop[], total: number }>;
  createShop(shop: InsertShop): Promise<Shop>;
  updateShop(id: string, updates: Partial<InsertShop>): Promise<Shop>;


  // Transaction management
  getTransaction(id: string): Promise<Transaction | undefined>;
  getShopTransactions(shopId: string, page?: number, limit?: number): Promise<{ transactions: Transaction[], total: number }>;
  getAllTransactions(page?: number, limit?: number): Promise<{ transactions: Transaction[], total: number }>;
  createTransaction(transaction: InsertTransaction): Promise<Transaction>;
  updateTransaction(id: string, updates: Partial<InsertTransaction>): Promise<Transaction>;

  // Product management
  getProduct(id: string): Promise<Product | undefined>;
  getShopProducts(shopId: string): Promise<Product[]>;
  createProduct(product: InsertProduct): Promise<Product>;
  updateProduct(id: string, updates: Partial<InsertProduct>): Promise<Product>;
  deleteProduct(id: string): Promise<void>;

  // Shared product catalog (CSV-seeded master list)
  getCatalogProduct(id: string): Promise<CatalogProduct | undefined>;
  searchCatalogProducts(query: string, opts?: { category?: string; limit?: number }): Promise<CatalogProduct[]>;
  listCatalogProducts(opts?: { category?: string; limit?: number; offset?: number }): Promise<{ items: CatalogProduct[]; total: number }>;
  createCatalogProduct(product: InsertCatalogProduct): Promise<CatalogProduct>;
  upsertCatalogProductByBarcode(product: InsertCatalogProduct): Promise<CatalogProduct>;
  bulkCreateCatalogProducts(products: InsertCatalogProduct[]): Promise<{ created: number; updated: number }>;

  // Sale items
  createSaleItem(saleItem: InsertSaleItem): Promise<SaleItem>;
  getTransactionSaleItems(transactionId: string): Promise<SaleItem[]>;

  // Expense management
  getExpense(id: string): Promise<Expense | undefined>;
  getShopExpenses(shopId: string, page?: number, limit?: number): Promise<{ expenses: Expense[], total: number }>;
  createExpense(expense: InsertExpense): Promise<Expense>;
  updateExpense(id: string, updates: Partial<InsertExpense>): Promise<Expense>;
  deleteExpense(id: string): Promise<void>;
  getExpensesByDateRange(shopId: string, startDate: Date, endDate: Date): Promise<Expense[]>;
  getExpensesByCategory(shopId: string, category: string): Promise<Expense[]>;

  // Loan management
  getLoan(id: string): Promise<Loan | undefined>;
  getShopLoans(shopId: string): Promise<Loan[]>;
  getAllLoans(status?: string, page?: number, limit?: number): Promise<{ loans: Loan[], total: number }>;
  createLoan(loan: InsertLoan): Promise<Loan>;
  updateLoan(id: string, updates: Partial<InsertLoan>): Promise<Loan>;

  // Loan repayments
  createLoanRepayment(repayment: InsertLoanRepayment): Promise<LoanRepayment>;
  getLoanRepayments(loanId: string): Promise<LoanRepayment[]>;

  // Mobile money configs
  getMobileMoneyConfig(operator: string): Promise<MobileMoneyConfig | undefined>;
  getAllMobileMoneyConfigs(): Promise<MobileMoneyConfig[]>;
  createMobileMoneyConfig(config: InsertMobileMoneyConfig): Promise<MobileMoneyConfig>;
  updateMobileMoneyConfig(id: string, updates: Partial<InsertMobileMoneyConfig>): Promise<MobileMoneyConfig>;

  // System settings
  getSystemSetting(key: string): Promise<SystemSetting | undefined>;
  getAllSystemSettings(): Promise<SystemSetting[]>;
  createSystemSetting(setting: InsertSystemSetting): Promise<SystemSetting>;
  updateSystemSetting(key: string, value: string, updatedBy?: string): Promise<SystemSetting>;

  // Cohort policy management
  getCohortPolicy(cohort: string): Promise<CohortPolicy | undefined>;
  getAllCohortPolicies(): Promise<CohortPolicy[]>;
  createCohortPolicy(policy: InsertCohortPolicy): Promise<CohortPolicy>;
  updateCohortPolicy(id: string, updates: Partial<InsertCohortPolicy>): Promise<CohortPolicy>;
  deleteCohortPolicy(id: string): Promise<void>;

  // Risk assessment management
  createRiskAssessment(assessment: InsertRiskAssessment): Promise<RiskAssessment>;
  getShopRiskAssessments(shopId: string): Promise<RiskAssessment[]>;
  getLatestRiskAssessment(shopId: string): Promise<RiskAssessment | undefined>;
  getLoanRiskAssessment(loanId: string): Promise<RiskAssessment | undefined>;

  // Sales analytics for risk assessment
  getShopSalesLast14Days(shopId: string): Promise<number>;
  getShopSalesLast30Days(shopId: string): Promise<number>;
  getShopSalesStability(shopId: string, days: number): Promise<number>;

  // Customer rewards management
  getCustomer(id: string): Promise<Customer | undefined>;
  getCustomerByPhone(phone: string): Promise<Customer | undefined>;
  createCustomer(customer: InsertCustomer): Promise<Customer>;
  updateCustomer(id: string, updates: Partial<InsertCustomer>): Promise<Customer>;
  updateCustomerPoints(customerId: string, pointsToAdd: number, totalSpentToAdd: number): Promise<Customer>;
  createRewardsTransaction(transaction: InsertRewardsTransaction): Promise<RewardsTransaction>;
  getRewardsTransaction(id: string): Promise<RewardsTransaction | undefined>;
  getCustomerRewardsTransactions(customerId: string): Promise<RewardsTransaction[]>;
  getShopRepaymentHistory(shopId: string): Promise<{ totalLoans: number; repaidOnTime: number; averageRepaymentDays: number }>;

  // Analytics and reporting
  getDashboardMetrics(): Promise<{
    totalShops: number;
    activeShops: number;
    totalLoans: string;
    monthlyTransactions: number;
    totalRevenue: string;
    defaultRate: string;
  }>;
  getRevenueData(days: number): Promise<Array<{ date: string; revenue: string; transactions: number }>>;
  getTopShopsByRevenue(limit?: number): Promise<Array<{ shop: Shop; revenue: string; transactions: number }>>;
  getLoanStatsByStatus(): Promise<Array<{ status: string; count: number; amount: string }>>;

  // Employees (cashiers attached to one shop)
  getShopEmployees(shopId: string, includeInactive?: boolean): Promise<User[]>;

  // Shifts / cash-up
  getShift(id: string): Promise<Shift | undefined>;
  getOpenShiftForUser(shopId: string, userId: string): Promise<Shift | undefined>;
  getShopShifts(shopId: string, page?: number, limit?: number): Promise<{ shifts: Shift[], total: number }>;
  createShift(shift: InsertShift): Promise<Shift>;
  updateShift(id: string, updates: Partial<InsertShift>): Promise<Shift>;
  getShiftTotals(shiftId: string): Promise<ShiftTotals>;

  // Refunds
  getRefund(id: string): Promise<Refund | undefined>;
  getTransactionRefunds(transactionId: string): Promise<Refund[]>;
  getShopRefunds(shopId: string, page?: number, limit?: number): Promise<{ refunds: Refund[], total: number }>;
  createRefund(refund: InsertRefund, items: InsertRefundItem[]): Promise<Refund>;
  getRefundItems(refundId: string): Promise<RefundItem[]>;
}

/** Aggregated money movement for one till session. */
export interface ShiftTotals {
  cashSales: number;
  cardSales: number;
  mobileMoneySales: number;
  creditSales: number;
  cashRefunds: number;
  salesCount: number;
  refundCount: number;
}

export class DatabaseStorage implements IStorage {
  // User management
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user || undefined;
  }

  async getUserByPhone(phone: string): Promise<User | undefined> {
    const normalised = phone.replace(/[\s\-()]/g, '');
    const [user] = await db.select().from(users).where(eq(users.phone, normalised));
    return user || undefined;
  }

  async getUserByActivationCode(code: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.activationCode, code));
    return user || undefined;
  }

  async setUserActivationCode(userId: string, code: string): Promise<User> {
    const [user] = await db.update(users)
      .set({ activationCode: code, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async getAllUsers(page = 1, limit = 50): Promise<{ users: User[], total: number }> {
    const offset = (page - 1) * limit;
    
    const [usersResult, totalResult] = await Promise.all([
      db.select().from(users).limit(limit).offset(offset).orderBy(desc(users.createdAt)),
      db.select({ count: count() }).from(users)
    ]);
    
    return {
      users: usersResult,
      total: totalResult[0].count
    };
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values({
      ...insertUser,
      updatedAt: new Date()
    }).returning();
    return user;
  }

  async updateUser(id: string, updates: Partial<InsertUser>): Promise<User> {
    const [user] = await db.update(users)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  // Shop management
  async getShop(id: string): Promise<Shop | undefined> {
    const [shop] = await db.select().from(shops).where(eq(shops.id, id));
    return shop || undefined;
  }

  async getShopsByOwner(ownerId: string): Promise<Shop[]> {
    return await db.select().from(shops).where(eq(shops.ownerId, ownerId));
  }

  async getAllShops(page = 1, limit = 20): Promise<{ shops: any[], total: number }> {
    const offset = (page - 1) * limit;

    const [shopsResult, totalResult] = await Promise.all([
      db.select({
        id: shops.id,
        ownerId: shops.ownerId,
        name: shops.name,
        description: shops.description,
        address: shops.address,
        city: shops.city,
        country: shops.country,
        phone: shops.phone,
        status: shops.status,
        kycLevel: shops.kycLevel,
        riskCohort: shops.riskCohort,
        createdAt: shops.createdAt,
        createdByAgent: shops.createdByAgent,
        agentName: sql<string>`CASE WHEN shops.created_by_agent IS NOT NULL THEN (SELECT CONCAT(first_name, ' ', last_name) FROM users WHERE id = shops.created_by_agent) ELSE NULL END`,
        agentEmail: sql<string>`CASE WHEN shops.created_by_agent IS NOT NULL THEN (SELECT email FROM users WHERE id = shops.created_by_agent) ELSE NULL END`
      })
      .from(shops)
      .limit(limit)
      .offset(offset)
      .orderBy(desc(shops.createdAt)),
      db.select({ count: count() }).from(shops)
    ]);

    return { shops: shopsResult, total: totalResult[0].count };
  }

  async createShop(insertShop: InsertShop): Promise<Shop> {
    const [shop] = await db.insert(shops).values({
      ...insertShop,
      updatedAt: new Date()
    }).returning();
    return shop;
  }

  async updateShop(id: string, updates: Partial<InsertShop>): Promise<Shop> {
    const [shop] = await db.update(shops)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(shops.id, id))
      .returning();
    return shop;
  }

  // Branch management
  async getBranchById(id: string): Promise<Branch | undefined> {
    const [branch] = await db.select().from(branches).where(eq(branches.id, id));
    return branch || undefined;
  }

  async getAllBranches(): Promise<Branch[]> {
    return await db.select().from(branches).orderBy(desc(branches.createdAt));
  }

  async getBranchesByShop(shopId: string): Promise<Branch[]> {
    return await db.select().from(branches)
      .where(eq(branches.shopId, shopId))
      .orderBy(desc(branches.createdAt));
  }

  async createBranch(insertBranch: InsertBranch): Promise<Branch> {
    const [branch] = await db.insert(branches).values({
      ...insertBranch,
      updatedAt: new Date()
    }).returning();
    return branch;
  }

  async updateBranch(id: string, updates: Partial<InsertBranch>): Promise<Branch> {
    const [branch] = await db.update(branches)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(branches.id, id))
      .returning();
    return branch;
  }

  async deleteBranch(id: string): Promise<void> {
    await db.delete(branches).where(eq(branches.id, id));
  }

  async getBranch(id: string): Promise<Branch | undefined> {
    return this.getBranchById(id);
  }

  async getBranchesByShops(shopIds: string[]): Promise<Branch[]> {
    if (shopIds.length === 0) return [];
    const result = await db.select()
      .from(branches)
      .where(inArray(branches.shopId, shopIds))
      .orderBy(desc(branches.createdAt));
    return result;
  }

  async getBranchesByManager(managerId: string): Promise<Branch[]> {
    const result = await db.select()
      .from(branches)
      .where(eq(branches.managerId, managerId))
      .orderBy(desc(branches.createdAt));
    return result;
  }

  async getBranchTransactions(branchId: string): Promise<Transaction[]> {
    const result = await db.select()
      .from(transactions)
      .where(eq(transactions.branchId, branchId))
      .orderBy(desc(transactions.createdAt));
    return result;
  }

  async getBranchAnalytics(branchId: string): Promise<any> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // Get branch transactions
    const branchTransactions = await db.select({
      amount: transactions.amount,
      type: transactions.type,
      status: transactions.status,
      createdAt: transactions.createdAt
    }).from(transactions)
      .where(and(
        eq(transactions.branchId, branchId),
        eq(transactions.status, 'completed')
      ));

    // Calculate metrics
    const totalSales = branchTransactions.reduce((sum, t) => sum + Number(t.amount), 0);

    const todayTransactions = branchTransactions.filter(t =>
      t.createdAt >= startOfToday
    );
    const todaySales = todayTransactions.reduce((sum, t) => sum + Number(t.amount), 0);

    const monthTransactions = branchTransactions.filter(t =>
      t.createdAt >= startOfMonth
    );
    const monthlySales = monthTransactions.reduce((sum, t) => sum + Number(t.amount), 0);

    return {
      totalSales: totalSales.toFixed(2),
      todaySales: todaySales.toFixed(2),
      monthlySales: monthlySales.toFixed(2),
      totalTransactions: branchTransactions.length,
      todayTransactions: todayTransactions.length,
      monthlyTransactions: monthTransactions.length
    };
  }

  // Transaction management
  async getTransaction(id: string): Promise<Transaction | undefined> {
    const [transaction] = await db.select().from(transactions).where(eq(transactions.id, id));
    return transaction || undefined;
  }

  async getShopTransactions(shopId: string, page = 1, limit = 20): Promise<{ transactions: Transaction[], total: number }> {
    const offset = (page - 1) * limit;

    const [transactionsResult, totalResult] = await Promise.all([
      db.select().from(transactions)
        .where(eq(transactions.shopId, shopId))
        .limit(limit)
        .offset(offset)
        .orderBy(desc(transactions.createdAt)),
      db.select({ count: count() }).from(transactions).where(eq(transactions.shopId, shopId))
    ]);

    return { transactions: transactionsResult, total: totalResult[0].count };
  }

  async getAllTransactions(page = 1, limit = 20): Promise<{ transactions: Transaction[], total: number }> {
    const offset = (page - 1) * limit;

    const [transactionsResult, totalResult] = await Promise.all([
      db.select().from(transactions)
        .limit(limit)
        .offset(offset)
        .orderBy(desc(transactions.createdAt)),
      db.select({ count: count() }).from(transactions)
    ]);

    return { transactions: transactionsResult, total: totalResult[0].count };
  }

  async createTransaction(insertTransaction: InsertTransaction): Promise<Transaction> {
    const [transaction] = await db.insert(transactions).values(insertTransaction).returning();
    return transaction;
  }

  async updateTransaction(id: string, updates: Partial<InsertTransaction>): Promise<Transaction> {
    const [transaction] = await db.update(transactions)
      .set(updates)
      .where(eq(transactions.id, id))
      .returning();
    return transaction;
  }

  // Product management
  async getProduct(id: string): Promise<Product | undefined> {
    const [product] = await db.select().from(products).where(eq(products.id, id));
    return product || undefined;
  }

  async getShopProducts(shopId: string): Promise<Product[]> {
    return await db.select().from(products)
      .where(and(eq(products.shopId, shopId), eq(products.isActive, true)))
      .orderBy(asc(products.name));
  }

  async getBranchProducts(branchId: string): Promise<Product[]> {
    return await db.select().from(products)
      .where(and(eq(products.branchId, branchId), eq(products.isActive, true)))
      .orderBy(asc(products.name));
  }

  async createProduct(insertProduct: InsertProduct): Promise<Product> {
    const [product] = await db.insert(products).values({
      ...insertProduct,
      updatedAt: new Date()
    }).returning();
    return product;
  }

  async updateProduct(id: string, updates: Partial<InsertProduct>): Promise<Product> {
    const [product] = await db.update(products)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    return product;
  }

  async deleteProduct(id: string): Promise<void> {
    await db.update(products)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(products.id, id));
  }


  // ---- Shared product catalog ----

  async getCatalogProduct(id: string): Promise<CatalogProduct | undefined> {
    const [row] = await db.select().from(catalogProducts).where(eq(catalogProducts.id, id));
    return row || undefined;
  }

  async searchCatalogProducts(query: string, opts: { category?: string; limit?: number } = {}): Promise<CatalogProduct[]> {
    const limit = Math.min(Math.max(opts.limit ?? 40, 1), 100);
    const q = (query || '').trim();
    const conditions = [eq(catalogProducts.isActive, true)];
    if (opts.category) {
      conditions.push(eq(catalogProducts.category, opts.category));
    }
    if (q) {
      const likeQ = '%' + q.replace(/[%_]/g, '') + '%';
      conditions.push(or(
        sql`lower(${catalogProducts.name}) like lower(${likeQ})`,
        sql`lower(coalesce(${catalogProducts.barcode}, '')) like lower(${likeQ})`,
        sql`lower(coalesce(${catalogProducts.category}, '')) like lower(${likeQ})`,
        sql`lower(coalesce(${catalogProducts.description}, '')) like lower(${likeQ})`,
      )!);
    }
    return await db.select().from(catalogProducts)
      .where(and(...conditions))
      .orderBy(asc(catalogProducts.name))
      .limit(limit);
  }

  async listCatalogProducts(opts: { category?: string; limit?: number; offset?: number } = {}): Promise<{ items: CatalogProduct[]; total: number }> {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
    const offset = Math.max(opts.offset ?? 0, 0);
    const conditions = [eq(catalogProducts.isActive, true)];
    if (opts.category) conditions.push(eq(catalogProducts.category, opts.category));
    const where = and(...conditions);
    const [{ value: total }] = await db.select({ value: count() }).from(catalogProducts).where(where);
    const items = await db.select().from(catalogProducts)
      .where(where)
      .orderBy(asc(catalogProducts.name))
      .limit(limit)
      .offset(offset);
    return { items, total: Number(total) || 0 };
  }

  async createCatalogProduct(insert: InsertCatalogProduct): Promise<CatalogProduct> {
    const [row] = await db.insert(catalogProducts).values({
      ...insert,
      updatedAt: new Date(),
    }).returning();
    return row;
  }

  async upsertCatalogProductByBarcode(insert: InsertCatalogProduct): Promise<CatalogProduct> {
    if (insert.barcode) {
      const [existing] = await db.select().from(catalogProducts)
        .where(and(eq(catalogProducts.barcode, insert.barcode), eq(catalogProducts.isActive, true)))
        .limit(1);
      if (existing) {
        const [row] = await db.update(catalogProducts)
          .set({ ...insert, updatedAt: new Date() })
          .where(eq(catalogProducts.id, existing.id))
          .returning();
        return row;
      }
    }
    return this.createCatalogProduct(insert);
  }

  async bulkCreateCatalogProducts(items: InsertCatalogProduct[]): Promise<{ created: number; updated: number }> {
    let created = 0;
    let updated = 0;
    for (const item of items) {
      if (item.barcode) {
        const [existing] = await db.select().from(catalogProducts)
          .where(eq(catalogProducts.barcode, item.barcode))
          .limit(1);
        if (existing) {
          await db.update(catalogProducts)
            .set({ ...item, isActive: true, updatedAt: new Date() })
            .where(eq(catalogProducts.id, existing.id));
          updated++;
          continue;
        }
      }
      await db.insert(catalogProducts).values({ ...item, updatedAt: new Date() });
      created++;
    }
    return { created, updated };
  }

  // Sale items
  async createSaleItem(insertSaleItem: InsertSaleItem): Promise<SaleItem> {
    const [saleItem] = await db.insert(saleItems).values(insertSaleItem).returning();
    return saleItem;
  }

  async getTransactionSaleItems(transactionId: string): Promise<SaleItem[]> {
    return await db.select().from(saleItems).where(eq(saleItems.transactionId, transactionId));
  }

  // Loan management
  async getLoan(id: string): Promise<Loan | undefined> {
    const [loan] = await db.select().from(loans).where(eq(loans.id, id));
    return loan || undefined;
  }

  async getShopLoans(shopId: string): Promise<Loan[]> {
    try {
      return await db.select().from(loans)
        .where(eq(loans.shopId, shopId))
        .orderBy(desc(loans.createdAt));
    } catch (error) {
      console.error(`Error fetching loans for shop ${shopId}:`, error);
      return [];
    }
  }

  async getAllLoans(status?: string, page = 1, limit = 20): Promise<{ loans: Loan[], total: number }> {
    const offset = (page - 1) * limit;

    const whereCondition = status ? eq(loans.status, status as any) : undefined;

    const [loansResult, totalResult] = await Promise.all([
      db.select().from(loans)
        .where(whereCondition)
        .limit(limit)
        .offset(offset)
        .orderBy(desc(loans.createdAt)),
      db.select({ count: count() }).from(loans).where(whereCondition)
    ]);

    return { loans: loansResult, total: totalResult[0].count };
  }

  async createLoan(insertLoan: InsertLoan): Promise<Loan> {
    const [loan] = await db.insert(loans).values({
      ...insertLoan,
      updatedAt: new Date()
    }).returning();
    return loan;
  }

  async updateLoan(id: string, updates: Partial<InsertLoan>): Promise<Loan> {
    const [loan] = await db.update(loans)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(loans.id, id))
      .returning();
    return loan;
  }

  // Loan repayments
  async createLoanRepayment(insertRepayment: InsertLoanRepayment): Promise<LoanRepayment> {
    const [repayment] = await db.insert(loanRepayments).values(insertRepayment).returning();
    return repayment;
  }

  async getLoanRepayments(loanId: string): Promise<LoanRepayment[]> {
    return await db.select().from(loanRepayments)
      .where(eq(loanRepayments.loanId, loanId))
      .orderBy(desc(loanRepayments.repaymentDate));
  }

  // Mobile money configs
  async getMobileMoneyConfig(operator: string): Promise<MobileMoneyConfig | undefined> {
    const [config] = await db.select().from(mobileMoneyConfigs)
      .where(eq(mobileMoneyConfigs.operator, operator as any));
    return config || undefined;
  }

  async getAllMobileMoneyConfigs(): Promise<MobileMoneyConfig[]> {
    return await db.select().from(mobileMoneyConfigs).where(eq(mobileMoneyConfigs.isActive, true));
  }

  async createMobileMoneyConfig(insertConfig: InsertMobileMoneyConfig): Promise<MobileMoneyConfig> {
    const [config] = await db.insert(mobileMoneyConfigs).values({
      ...insertConfig,
      updatedAt: new Date()
    }).returning();
    return config;
  }

  async updateMobileMoneyConfig(id: string, updates: Partial<InsertMobileMoneyConfig>): Promise<MobileMoneyConfig> {
    const [config] = await db.update(mobileMoneyConfigs)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(mobileMoneyConfigs.id, id))
      .returning();
    return config;
  }

  // System settings
  async getSystemSetting(key: string): Promise<SystemSetting | undefined> {
    const [setting] = await db.select().from(systemSettings).where(eq(systemSettings.key, key));
    return setting || undefined;
  }

  async getAllSystemSettings(): Promise<SystemSetting[]> {
    return await db.select().from(systemSettings).orderBy(asc(systemSettings.category), asc(systemSettings.key));
  }

  async createSystemSetting(insertSetting: InsertSystemSetting): Promise<SystemSetting> {
    const [setting] = await db.insert(systemSettings).values({
      ...insertSetting,
      updatedAt: new Date()
    }).returning();
    return setting;
  }

  async updateSystemSetting(key: string, value: string, updatedBy?: string): Promise<SystemSetting> {
    console.log(`[DEBUG] Updating system setting: ${key} = ${value}`);
    
    // First try to update existing setting
    const [setting] = await db.update(systemSettings)
      .set({ value, updatedBy, updatedAt: new Date() })
      .where(eq(systemSettings.key, key))
      .returning();
    
    console.log(`[DEBUG] Update result:`, setting);
    
    // If no existing setting found, create a new one
    if (!setting) {
      console.log(`[DEBUG] No existing setting found, creating new one`);
      const newSetting = await this.createSystemSetting({
        key,
        value,
        updatedBy: updatedBy || 'system'
      });
      console.log(`[DEBUG] Created new setting:`, newSetting);
      return newSetting;
    }
    
    return setting;
  }

  // Analytics and reporting
  async getDashboardMetrics(): Promise<{
    totalShops: number;
    activeShops: number;
    totalLoans: string;
    monthlyTransactions: number;
    totalRevenue: string;
    defaultRate: string;
  }> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalShopsResult,
      activeShopsResult,
      totalLoansResult,
      monthlyTransactionsResult,
      totalRevenueResult,
      defaultedLoansResult,
      allLoansResult
    ] = await Promise.all([
      db.select({ count: count() }).from(shops),
      db.select({ count: count() }).from(shops).where(eq(shops.status, 'active')),
      db.select({ sum: sum(loans.amount) }).from(loans).where(eq(loans.status, 'disbursed')),
      db.select({ count: count() }).from(transactions).where(gte(transactions.createdAt, monthStart)),
      db.select({ sum: sum(transactions.amount) }).from(transactions).where(eq(transactions.status, 'completed')),
      db.select({ count: count() }).from(loans).where(eq(loans.status, 'defaulted')),
      db.select({ count: count() }).from(loans)
    ]);

    const totalLoans = Number(totalLoansResult[0].sum || 0);
    const defaultedLoans = defaultedLoansResult[0].count;
    const allLoansCount = allLoansResult[0].count;
    const defaultRate = allLoansCount > 0 ? ((defaultedLoans / allLoansCount) * 100).toFixed(1) : '0.0';

    return {
      totalShops: totalShopsResult[0].count,
      activeShops: activeShopsResult[0].count,
      totalLoans: totalLoans.toFixed(2),
      monthlyTransactions: monthlyTransactionsResult[0].count,
      totalRevenue: (Number(totalRevenueResult[0].sum || 0)).toFixed(2),
      defaultRate
    };
  }

  async getRevenueData(days: number): Promise<Array<{ date: string; revenue: string; transactions: number }>> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - days);

    const result = await db.select({
      date: sql<string>`DATE(${transactions.createdAt})`,
      revenue: sum(transactions.amount),
      transactions: count(transactions.id)
    }).from(transactions)
      .where(
        and(
          gte(transactions.createdAt, startDate),
          lte(transactions.createdAt, endDate),
          eq(transactions.status, 'completed')
        )
      )
      .groupBy(sql`DATE(${transactions.createdAt})`)
      .orderBy(sql`DATE(${transactions.createdAt})`);

    return result.map(row => ({
      date: row.date,
      revenue: (Number(row.revenue || 0)).toFixed(2),
      transactions: row.transactions
    }));
  }

  async getTopShopsByRevenue(limit = 10): Promise<Array<{ shop: Shop; revenue: string; transactions: number }>> {
    const result = await db.select({
      shop: shops,
      revenue: sum(transactions.amount),
      transactions: count(transactions.id)
    }).from(shops)
      .leftJoin(transactions, eq(shops.id, transactions.shopId))
      .where(eq(transactions.status, 'completed'))
      .groupBy(shops.id)
      .orderBy(desc(sum(transactions.amount)))
      .limit(limit);

    return result.map(row => ({
      shop: row.shop,
      revenue: (Number(row.revenue || 0)).toFixed(2),
      transactions: row.transactions
    }));
  }

  async getLoanStatsByStatus(): Promise<Array<{ status: string; count: number; amount: string }>> {
    const result = await db.select({
      status: loans.status,
      count: count(loans.id),
      amount: sum(loans.amount)
    }).from(loans)
      .groupBy(loans.status);

    return result.map(row => ({
      status: row.status,
      count: row.count,
      amount: (Number(row.amount || 0)).toFixed(2)
    }));
  }

  // Expense management
  async getExpense(id: string): Promise<Expense | undefined> {
    const [expense] = await db.select().from(expenses).where(eq(expenses.id, id));
    return expense || undefined;
  }

  async getShopExpenses(shopId: string, page = 1, limit = 20): Promise<{ expenses: Expense[], total: number }> {
    const offset = (page - 1) * limit;

    const [expensesResult, totalResult] = await Promise.all([
      db.select().from(expenses)
        .where(eq(expenses.shopId, shopId))
        .limit(limit)
        .offset(offset)
        .orderBy(desc(expenses.date)),
      db.select({ count: count() }).from(expenses).where(eq(expenses.shopId, shopId))
    ]);

    return { expenses: expensesResult, total: totalResult[0].count };
  }

  async getBranchExpenses(branchId: string, page = 1, limit = 20): Promise<{ expenses: Expense[], total: number }> {
    const offset = (page - 1) * limit;

    const [expensesResult, totalResult] = await Promise.all([
      db.select().from(expenses)
        .where(eq(expenses.branchId, branchId))
        .limit(limit)
        .offset(offset)
        .orderBy(desc(expenses.date)),
      db.select({ count: count() }).from(expenses).where(eq(expenses.branchId, branchId))
    ]);

    return { expenses: expensesResult, total: totalResult[0].count };
  }

  async createExpense(insertExpense: InsertExpense): Promise<Expense> {
    const [expense] = await db.insert(expenses).values({
      ...insertExpense,
      updatedAt: new Date()
    }).returning();
    return expense;
  }

  async updateExpense(id: string, updates: Partial<InsertExpense>): Promise<Expense> {
    const [expense] = await db.update(expenses)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(expenses.id, id))
      .returning();
    return expense;
  }

  async deleteExpense(id: string): Promise<void> {
    await db.delete(expenses).where(eq(expenses.id, id));
  }

  async getExpensesByDateRange(shopId: string, startDate: Date, endDate: Date): Promise<Expense[]> {
    return await db.select().from(expenses)
      .where(
        and(
          eq(expenses.shopId, shopId),
          gte(expenses.date, startDate),
          lte(expenses.date, endDate)
        )
      )
      .orderBy(desc(expenses.date));
  }

  async getExpensesByCategory(shopId: string, category: string): Promise<Expense[]> {
    return await db.select().from(expenses)
      .where(
        and(
          eq(expenses.shopId, shopId),
          sql`${expenses.category} = ${category}`
        )
      )
      .orderBy(desc(expenses.date));
  }

  // Cohort policy management
  async getCohortPolicy(cohort: string): Promise<CohortPolicy | undefined> {
    const [policy] = await db.select().from(cohortPolicies).where(eq(cohortPolicies.cohort, cohort as any));
    return policy || undefined;
  }

  async getAllCohortPolicies(): Promise<CohortPolicy[]> {
    return await db.select().from(cohortPolicies).orderBy(asc(cohortPolicies.cohort));
  }

  async createCohortPolicy(insertPolicy: InsertCohortPolicy): Promise<CohortPolicy> {
    const [policy] = await db.insert(cohortPolicies).values({
      ...insertPolicy,
      updatedAt: new Date()
    }).returning();
    return policy;
  }

  async updateCohortPolicy(id: string, updates: Partial<InsertCohortPolicy>): Promise<CohortPolicy> {
    const [policy] = await db.update(cohortPolicies)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(cohortPolicies.id, id))
      .returning();
    return policy;
  }

  async deleteCohortPolicy(id: string): Promise<void> {
    await db.delete(cohortPolicies).where(eq(cohortPolicies.id, id));
  }

  // Risk assessment management
  async createRiskAssessment(insertAssessment: InsertRiskAssessment): Promise<RiskAssessment> {
    const [assessment] = await db.insert(riskAssessments).values(insertAssessment).returning();
    return assessment;
  }

  async getShopRiskAssessments(shopId: string): Promise<RiskAssessment[]> {
    return await db.select().from(riskAssessments)
      .where(eq(riskAssessments.shopId, shopId))
      .orderBy(desc(riskAssessments.createdAt));
  }

  async getLatestRiskAssessment(shopId: string): Promise<RiskAssessment | undefined> {
    const [assessment] = await db.select().from(riskAssessments)
      .where(eq(riskAssessments.shopId, shopId))
      .orderBy(desc(riskAssessments.createdAt))
      .limit(1);
    return assessment || undefined;
  }

  async getLoanRiskAssessment(loanId: string): Promise<RiskAssessment | undefined> {
    const [assessment] = await db.select().from(riskAssessments)
      .where(eq(riskAssessments.loanId, loanId))
      .limit(1);
    return assessment || undefined;
  }

  // Sales analytics for risk assessment
  async getShopSalesLast14Days(shopId: string): Promise<number> {
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    console.log(`[DEBUG] getShopSalesLast14Days for shop ${shopId}, date filter: ${fourteenDaysAgo}`);

    // Use pool.query directly for raw SQL
    const result = await pool.query(
      `SELECT COALESCE(SUM(CAST(amount AS DECIMAL)), 0) as total
       FROM transactions 
       WHERE shop_id = $1
       AND status = 'completed'
       AND created_at >= $2`,
      [shopId, fourteenDaysAgo]
    );

    const totalSales = Number(result.rows[0]?.total || 0);
    console.log(`[DEBUG] getShopSalesLast14Days result: ${totalSales}`);
    
    return totalSales;
  }

  async getShopSalesLast30Days(shopId: string): Promise<number> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Use pool.query directly for raw SQL
    const result = await pool.query(
      `SELECT COALESCE(SUM(CAST(amount AS DECIMAL)), 0) as total
       FROM transactions 
       WHERE shop_id = $1
       AND status = 'completed'
       AND created_at >= $2`,
      [shopId, thirtyDaysAgo]
    );

    const totalSales = Number(result.rows[0]?.total || 0);
    return totalSales;
  }

  async getShopSalesStability(shopId: string, days: number = 30): Promise<number> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Get daily sales for the period
    const dailySales = await db.select({
      date: sql<string>`date(${transactions.createdAt})`,
      total: sum(transactions.amount)
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.shopId, shopId),
        eq(transactions.status, 'completed'),
        gte(transactions.createdAt, startDate)
      )
    )
    .groupBy(sql`date(${transactions.createdAt})`)
    .orderBy(sql`date(${transactions.createdAt})`);

    if (dailySales.length < 7) return 0; // Not enough data

    const amounts = dailySales.map(d => Number(d.total || 0));
    const average = amounts.reduce((sum, val) => sum + val, 0) / amounts.length;
    
    // Calculate coefficient of variation (lower = more stable)
    const variance = amounts.reduce((sum, val) => sum + Math.pow(val - average, 2), 0) / amounts.length;
    const stdDev = Math.sqrt(variance);
    const coefficientOfVariation = average > 0 ? (stdDev / average) : 1;
    
    // Convert to stability score (0-100, higher = more stable)
    return Math.max(0, Math.min(100, (1 - coefficientOfVariation) * 100));
  }

  async getShopRepaymentHistory(shopId: string): Promise<{ totalLoans: number; repaidOnTime: number; averageRepaymentDays: number }> {
    const completedLoans = await db.select({
      id: loans.id,
      dueDate: loans.dueDate,
      status: loans.status,
      disbursementDate: loans.disbursementDate
    })
    .from(loans)
    .where(
      and(
        eq(loans.shopId, shopId),
        inArray(loans.status, ['completed', 'defaulted'])
      )
    );

    const totalLoans = completedLoans.length;
    let repaidOnTime = 0;
    let totalRepaymentDays = 0;

    for (const loan of completedLoans) {
      if (loan.status === 'completed') {
        repaidOnTime++;
        
        // Calculate actual repayment days
        if (loan.disbursementDate && loan.dueDate) {
          const repaymentDays = Math.ceil(
            (loan.dueDate.getTime() - loan.disbursementDate.getTime()) / (1000 * 60 * 60 * 24)
          );
          totalRepaymentDays += repaymentDays;
        }
      }
    }

    const averageRepaymentDays = totalLoans > 0 ? totalRepaymentDays / totalLoans : 0;

    return {
      totalLoans,
      repaidOnTime,
      averageRepaymentDays
    };
  }

  // Customer rewards management implementation
  async getCustomer(id: string): Promise<Customer | undefined> {
    const result = await db.select()
      .from(customers)
      .where(eq(customers.id, id))
      .limit(1);

    return result[0];
  }

  async getCustomerByPhone(phone: string): Promise<Customer | undefined> {
    const result = await db.select()
      .from(customers)
      .where(eq(customers.phone, phone))
      .limit(1);
    
    return result[0];
  }

  async createCustomer(customer: InsertCustomer): Promise<Customer> {
    const result = await db.insert(customers)
      .values(customer)
      .returning();
    
    return result[0];
  }

  async updateCustomer(id: string, updates: Partial<InsertCustomer>): Promise<Customer> {
    const result = await db.update(customers)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    
    return result[0];
  }

  async createRewardsTransaction(transaction: InsertRewardsTransaction): Promise<RewardsTransaction> {
    const result = await db.insert(rewardsTransactions)
      .values(transaction)
      .returning();
    
    return result[0];
  }

  async getRewardsTransaction(id: string): Promise<RewardsTransaction | undefined> {
    const result = await db.select()
      .from(rewardsTransactions)
      .where(eq(rewardsTransactions.id, id))
      .limit(1);

    return result[0];
  }

  async getCustomerRewardsTransactions(customerId: string): Promise<RewardsTransaction[]> {
    return await db.select()
      .from(rewardsTransactions)
      .where(eq(rewardsTransactions.customerId, customerId))
      .orderBy(desc(rewardsTransactions.createdAt));
  }

  async updateCustomerPoints(customerId: string, pointsToAdd: number, totalSpentToAdd: number): Promise<Customer> {
    // Get current customer data
    const customer = await db.select()
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1);

    if (!customer[0]) {
      throw new Error('Customer not found');
    }

    const currentPoints = customer[0].totalPoints || 0;
    const currentSpent = parseFloat(customer[0].totalSpent || '0');

    // Update customer with new points and total spent
    const result = await db.update(customers)
      .set({
        totalPoints: currentPoints + pointsToAdd,
        totalSpent: (currentSpent + totalSpentToAdd).toFixed(2),
        lastPurchase: new Date(),
        updatedAt: new Date()
      })
      .where(eq(customers.id, customerId))
      .returning();

    return result[0];
  }

  // ---- Employees ----

  async getShopEmployees(shopId: string, includeInactive = false): Promise<User[]> {
    const conditions = [eq(users.shopId, shopId), eq(users.role, 'employee')];
    if (!includeInactive) {
      conditions.push(eq(users.isActive, true));
    }
    return db.select().from(users)
      .where(and(...conditions))
      .orderBy(asc(users.firstName));
  }

  // ---- Shifts ----

  async getShift(id: string): Promise<Shift | undefined> {
    const [shift] = await db.select().from(shifts).where(eq(shifts.id, id));
    return shift || undefined;
  }

  async getOpenShiftForUser(shopId: string, userId: string): Promise<Shift | undefined> {
    const [shift] = await db.select().from(shifts)
      .where(and(
        eq(shifts.shopId, shopId),
        eq(shifts.userId, userId),
        eq(shifts.status, 'open'),
      ))
      .orderBy(desc(shifts.openedAt))
      .limit(1);
    return shift || undefined;
  }

  async getShopShifts(shopId: string, page = 1, limit = 20): Promise<{ shifts: Shift[], total: number }> {
    const offset = (page - 1) * limit;
    const rows = await db.select().from(shifts)
      .where(eq(shifts.shopId, shopId))
      .orderBy(desc(shifts.openedAt))
      .limit(limit)
      .offset(offset);
    const [{ value: total }] = await db.select({ value: count() }).from(shifts)
      .where(eq(shifts.shopId, shopId));
    return { shifts: rows, total: Number(total) };
  }

  async createShift(insertShift: InsertShift): Promise<Shift> {
    const [shift] = await db.insert(shifts).values(insertShift).returning();
    return shift;
  }

  async updateShift(id: string, updates: Partial<InsertShift>): Promise<Shift> {
    const [shift] = await db.update(shifts)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(shifts.id, id))
      .returning();
    return shift;
  }

  /**
   * Money that moved during one till session, split by payment method.
   * Only completed/partially-refunded sales count; failed and pending
   * rows never reached the drawer. Refunds are counted separately so
   * expected cash can subtract only the cash ones.
   */
  async getShiftTotals(shiftId: string): Promise<ShiftTotals> {
    const saleRows = await db.select({
      paymentMethod: transactions.paymentMethod,
      total: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
      rows: count(),
    })
      .from(transactions)
      .where(and(
        eq(transactions.shiftId, shiftId),
        inArray(transactions.status, ['completed', 'partially_refunded', 'refunded']),
      ))
      .groupBy(transactions.paymentMethod);

    const totals: ShiftTotals = {
      cashSales: 0,
      cardSales: 0,
      mobileMoneySales: 0,
      creditSales: 0,
      cashRefunds: 0,
      salesCount: 0,
      refundCount: 0,
    };

    for (const row of saleRows) {
      const amount = parseFloat(row.total || '0');
      totals.salesCount += Number(row.rows);
      switch (row.paymentMethod) {
        case 'cash': totals.cashSales += amount; break;
        case 'card': totals.cardSales += amount; break;
        case 'mobile_money': totals.mobileMoneySales += amount; break;
        case 'credit': totals.creditSales += amount; break;
      }
    }

    const [refundAgg] = await db.select({
      cashTotal: sql<string>`coalesce(sum(case when ${refunds.paymentMethod} = 'cash' then ${refunds.amount} else 0 end), 0)`,
      rows: count(),
    })
      .from(refunds)
      .where(eq(refunds.shiftId, shiftId));

    totals.cashRefunds = parseFloat(refundAgg?.cashTotal || '0');
    totals.refundCount = Number(refundAgg?.rows || 0);

    return totals;
  }

  // ---- Refunds ----

  async getRefund(id: string): Promise<Refund | undefined> {
    const [refund] = await db.select().from(refunds).where(eq(refunds.id, id));
    return refund || undefined;
  }

  async getTransactionRefunds(transactionId: string): Promise<Refund[]> {
    return db.select().from(refunds)
      .where(eq(refunds.transactionId, transactionId))
      .orderBy(desc(refunds.createdAt));
  }

  async getShopRefunds(shopId: string, page = 1, limit = 20): Promise<{ refunds: Refund[], total: number }> {
    const offset = (page - 1) * limit;
    const rows = await db.select().from(refunds)
      .where(eq(refunds.shopId, shopId))
      .orderBy(desc(refunds.createdAt))
      .limit(limit)
      .offset(offset);
    const [{ value: total }] = await db.select({ value: count() }).from(refunds)
      .where(eq(refunds.shopId, shopId));
    return { refunds: rows, total: Number(total) };
  }

  /**
   * Writes the refund, its line items, the stock restoration and the
   * original sale's new refunded total in one transaction. Either the
   * whole refund lands or none of it does — a partially applied refund
   * would silently corrupt both stock and the cash-up.
   */
  async createRefund(insertRefund: InsertRefund, items: InsertRefundItem[]): Promise<Refund> {
    return db.transaction(async (tx) => {
      const [refund] = await tx.insert(refunds).values(insertRefund).returning();

      if (items.length > 0) {
        await tx.insert(refundItems).values(
          items.map((item) => ({ ...item, refundId: refund.id })),
        );
      }

      if (insertRefund.restocked !== false) {
        for (const item of items) {
          if (!item.productId) continue;
          await tx.update(products)
            .set({
              stockQuantity: sql`coalesce(${products.stockQuantity}, 0) + ${item.quantity}`,
              updatedAt: new Date(),
            })
            .where(eq(products.id, item.productId));
        }
      }

      const [original] = await tx.select().from(transactions)
        .where(eq(transactions.id, insertRefund.transactionId));

      if (original) {
        const alreadyRefunded = parseFloat(original.refundedAmount || '0');
        const newRefunded = alreadyRefunded + parseFloat(String(insertRefund.amount));
        const saleTotal = parseFloat(original.amount);
        // Tolerate rounding noise from decimal round-trips.
        const fullyRefunded = newRefunded >= saleTotal - 0.005;

        await tx.update(transactions)
          .set({
            refundedAmount: newRefunded.toFixed(2),
            status: fullyRefunded ? 'refunded' : 'partially_refunded',
          })
          .where(eq(transactions.id, original.id));
      }

      return refund;
    });
  }

  async getRefundItems(refundId: string): Promise<RefundItem[]> {
    return db.select().from(refundItems)
      .where(eq(refundItems.refundId, refundId))
      .orderBy(asc(refundItems.createdAt));
  }
}

export const storage = new DatabaseStorage();