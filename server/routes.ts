import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { 
  insertUserSchema, insertShopSchema, insertTransactionSchema, 
  insertProductSchema, insertLoanSchema, loginSchema 
} from "@shared/schema";
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { authenticateToken, requireAdmin } from './middleware/auth';
import { loanEngine } from './services/loanEngine';
import { mobileMoneyService } from './services/mobileMoneyService';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

export async function registerRoutes(app: Express): Promise<Server> {
  // Authentication routes
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = loginSchema.parse(req.body);
      
      const user = await storage.getUserByUsername(username);
      if (!user || !await bcrypt.compare(password, user.password)) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      const token = jwt.sign(
        { userId: user.id, username: user.username, role: user.role },
        JWT_SECRET,
        { expiresIn: '24h' }
      );

      res.json({ 
        token, 
        user: { 
          id: user.id, 
          username: user.username, 
          email: user.email, 
          role: user.role,
          firstName: user.firstName,
          lastName: user.lastName
        } 
      });
    } catch (error) {
      res.status(400).json({ message: "Invalid request data" });
    }
  });

  app.post("/api/auth/register", async (req, res) => {
    try {
      const userData = insertUserSchema.parse(req.body);
      
      // Check if user already exists
      const existingUser = await storage.getUserByUsername(userData.username);
      if (existingUser) {
        return res.status(409).json({ message: "Username already exists" });
      }

      const existingEmail = await storage.getUserByEmail(userData.email);
      if (existingEmail) {
        return res.status(409).json({ message: "Email already exists" });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(userData.password, 10);
      
      const user = await storage.createUser({
        ...userData,
        password: hashedPassword
      });

      const token = jwt.sign(
        { userId: user.id, username: user.username, role: user.role },
        JWT_SECRET,
        { expiresIn: '24h' }
      );

      res.status(201).json({ 
        token, 
        user: { 
          id: user.id, 
          username: user.username, 
          email: user.email, 
          role: user.role,
          firstName: user.firstName,
          lastName: user.lastName
        } 
      });
    } catch (error) {
      res.status(400).json({ message: "Invalid request data" });
    }
  });

  // Dashboard analytics (Admin only)
  app.get("/api/dashboard/metrics", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const metrics = await storage.getDashboardMetrics();
      res.json(metrics);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch dashboard metrics" });
    }
  });

  app.get("/api/dashboard/revenue", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const revenueData = await storage.getRevenueData(days);
      res.json(revenueData);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch revenue data" });
    }
  });

  app.get("/api/dashboard/top-shops", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const topShops = await storage.getTopShopsByRevenue(limit);
      res.json(topShops);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch top shops" });
    }
  });

  // Shops management
  app.get("/api/shops", authenticateToken, async (req, res) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      
      if (req.user?.role === 'admin') {
        const result = await storage.getAllShops(page, limit);
        res.json(result);
      } else {
        const shops = await storage.getShopsByOwner(req.user!.userId);
        res.json({ shops, total: shops.length });
      }
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch shops" });
    }
  });

  app.get("/api/shops/:id", authenticateToken, async (req, res) => {
    try {
      const shop = await storage.getShop(req.params.id);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      // Check authorization
      if (req.user?.role !== 'admin' && shop.ownerId !== req.user?.userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      res.json(shop);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch shop" });
    }
  });

  app.post("/api/shops", authenticateToken, async (req, res) => {
    try {
      const shopData = insertShopSchema.parse(req.body);
      
      // Set owner to current user if not admin
      if (req.user?.role !== 'admin') {
        shopData.ownerId = req.user!.userId;
      }

      const shop = await storage.createShop(shopData);
      res.status(201).json(shop);
    } catch (error) {
      res.status(400).json({ message: "Invalid shop data" });
    }
  });

  app.put("/api/shops/:id", authenticateToken, async (req, res) => {
    try {
      const shop = await storage.getShop(req.params.id);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      // Check authorization
      if (req.user?.role !== 'admin' && shop.ownerId !== req.user?.userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const updates = insertShopSchema.partial().parse(req.body);
      const updatedShop = await storage.updateShop(req.params.id, updates);
      res.json(updatedShop);
    } catch (error) {
      res.status(400).json({ message: "Invalid update data" });
    }
  });

  // Transactions management
  app.get("/api/transactions", authenticateToken, async (req, res) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const shopId = req.query.shopId as string;

      let result;
      if (shopId) {
        // Check authorization for shop transactions
        if (req.user?.role !== 'admin') {
          const shop = await storage.getShop(shopId);
          if (!shop || shop.ownerId !== req.user?.userId) {
            return res.status(403).json({ message: "Access denied" });
          }
        }
        result = await storage.getShopTransactions(shopId, page, limit);
      } else if (req.user?.role === 'admin') {
        result = await storage.getAllTransactions(page, limit);
      } else {
        return res.status(403).json({ message: "Access denied" });
      }

      res.json(result);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch transactions" });
    }
  });

  app.post("/api/transactions", authenticateToken, async (req, res) => {
    try {
      const transactionData = insertTransactionSchema.parse(req.body);
      
      // Verify shop ownership
      const shop = await storage.getShop(transactionData.shopId);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      if (req.user?.role !== 'admin' && shop.ownerId !== req.user?.userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Generate reference if not provided
      if (!transactionData.reference) {
        transactionData.reference = `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      }

      // Calculate commission for airtime/data sales
      if (transactionData.type === 'airtime' || transactionData.type === 'data') {
        const commissionRate = Number(shop.commission || 0.025); // 2.5% default
        transactionData.commission = (Number(transactionData.amount) * commissionRate).toString();
      }

      const transaction = await storage.createTransaction(transactionData);

      // Process mobile money transaction if applicable
      if (transactionData.paymentMethod === 'mobile_money' && transactionData.mobileOperator) {
        try {
          await mobileMoneyService.processPayment(transaction);
        } catch (error) {
          console.error('Mobile money processing failed:', error);
          // Update transaction status to failed
          await storage.updateTransaction(transaction.id, { status: 'failed' });
          return res.status(422).json({ message: "Mobile money payment failed" });
        }
      }

      // Update shop total sales
      if (transaction.status === 'completed') {
        const newTotalSales = (Number(shop.totalSales) + Number(transaction.amount)).toString();
        await storage.updateShop(shop.id, { totalSales: newTotalSales });
      }

      res.status(201).json(transaction);
    } catch (error) {
      res.status(400).json({ message: "Invalid transaction data" });
    }
  });

  // Loans management
  app.get("/api/loans", authenticateToken, async (req, res) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const status = req.query.status as string;
      const shopId = req.query.shopId as string;

      if (shopId) {
        // Check authorization for shop loans
        if (req.user?.role !== 'admin') {
          const shop = await storage.getShop(shopId);
          if (!shop || shop.ownerId !== req.user?.userId) {
            return res.status(403).json({ message: "Access denied" });
          }
        }
        const loans = await storage.getShopLoans(shopId);
        res.json({ loans, total: loans.length });
      } else if (req.user?.role === 'admin') {
        const result = await storage.getAllLoans(status, page, limit);
        res.json(result);
      } else {
        return res.status(403).json({ message: "Access denied" });
      }
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch loans" });
    }
  });

  app.post("/api/loans", authenticateToken, async (req, res) => {
    try {
      const loanData = insertLoanSchema.parse(req.body);
      
      // Verify shop ownership
      const shop = await storage.getShop(loanData.shopId);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      if (req.user?.role !== 'admin' && shop.ownerId !== req.user?.userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Calculate risk score and loan terms
      const riskAssessment = await loanEngine.assessRisk(shop.id);
      const interestRate = loanEngine.calculateInterestRate(riskAssessment.score);
      const totalAmount = loanEngine.calculateTotalAmount(Number(loanData.amount), interestRate, loanData.termDays);

      const loan = await storage.createLoan({
        ...loanData,
        riskScore: riskAssessment.score.toString(),
        interestRate: interestRate.toString(),
        totalAmount: totalAmount.toString()
      });

      res.status(201).json(loan);
    } catch (error) {
      res.status(400).json({ message: "Invalid loan data" });
    }
  });

  app.put("/api/loans/:id/approve", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const loan = await storage.getLoan(req.params.id);
      if (!loan) {
        return res.status(404).json({ message: "Loan not found" });
      }

      if (loan.status !== 'pending') {
        return res.status(400).json({ message: "Loan is not pending approval" });
      }

      const updatedLoan = await storage.updateLoan(req.params.id, {
        status: 'approved',
        approvalDate: new Date()
      });

      res.json(updatedLoan);
    } catch (error) {
      res.status(500).json({ message: "Failed to approve loan" });
    }
  });

  app.put("/api/loans/:id/disburse", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const loan = await storage.getLoan(req.params.id);
      if (!loan) {
        return res.status(404).json({ message: "Loan not found" });
      }

      if (loan.status !== 'approved') {
        return res.status(400).json({ message: "Loan must be approved before disbursement" });
      }

      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + loan.termDays);

      const updatedLoan = await storage.updateLoan(req.params.id, {
        status: 'disbursed',
        disbursementDate: new Date(),
        dueDate
      });

      // Update shop credit limit and current debt
      const shop = await storage.getShop(loan.shopId);
      if (shop) {
        const newDebt = (Number(shop.currentDebt) + Number(loan.amount)).toString();
        await storage.updateShop(shop.id, { currentDebt: newDebt });
      }

      res.json(updatedLoan);
    } catch (error) {
      res.status(500).json({ message: "Failed to disburse loan" });
    }
  });

  // Products management
  app.get("/api/shops/:shopId/products", authenticateToken, async (req, res) => {
    try {
      // Verify shop access
      const shop = await storage.getShop(req.params.shopId);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      if (req.user?.role !== 'admin' && shop.ownerId !== req.user?.userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const products = await storage.getShopProducts(req.params.shopId);
      res.json(products);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch products" });
    }
  });

  app.post("/api/shops/:shopId/products", authenticateToken, async (req, res) => {
    try {
      // Verify shop access
      const shop = await storage.getShop(req.params.shopId);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      if (req.user?.role !== 'admin' && shop.ownerId !== req.user?.userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const productData = insertProductSchema.parse(req.body);
      productData.shopId = req.params.shopId;

      const product = await storage.createProduct(productData);
      res.status(201).json(product);
    } catch (error) {
      res.status(400).json({ message: "Invalid product data" });
    }
  });

  // Mobile money webhook endpoint
  app.post("/api/webhooks/mobile-money", async (req, res) => {
    try {
      const { reference, status, operator } = req.body;
      
      if (!reference) {
        return res.status(400).json({ message: "Reference is required" });
      }

      // Find transaction by reference
      const transactions = await storage.getAllTransactions(1, 1000);
      const transaction = transactions.transactions.find(t => t.reference === reference);
      
      if (!transaction) {
        return res.status(404).json({ message: "Transaction not found" });
      }

      // Update transaction status based on webhook
      const newStatus = status === 'success' ? 'completed' : 'failed';
      await storage.updateTransaction(transaction.id, { 
        status: newStatus,
        completedAt: new Date()
      });

      res.json({ message: "Webhook processed successfully" });
    } catch (error) {
      res.status(500).json({ message: "Webhook processing failed" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
