import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { 
  insertUserSchema, insertShopSchema, insertTransactionSchema, 
  insertProductSchema, insertLoanSchema, insertExpenseSchema, loginSchema
} from "@shared/schema";
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { authenticateToken, requireAdmin } from './middleware/auth';
import { loanEngine } from './services/loanEngine';
import { riskAssessmentEngine } from './services/riskAssessment';
import { insertCohortPolicySchema } from '@shared/schema';

// Helper function to generate branch credentials
function generateBranchCredentials(branchName: string) {
  const sanitizedName = branchName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const randomSuffix = Math.random().toString(36).substring(2, 8);
  const username = `${sanitizedName}_${randomSuffix}`;
  const password = Math.random().toString(36).substring(2, 12) + Math.random().toString(36).substring(2, 4).toUpperCase();
  return { username, password };
}
import { mobileMoneyService } from './services/mobileMoneyService';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Initialize default cohort policies on startup
const initializeCohortPolicies = async () => {
  try {
    const existingPolicies = await storage.getAllCohortPolicies();
    if (existingPolicies.length === 0) {
      const defaultPolicies = [
        {
          cohort: 'A' as const,
          name: 'Prime',
          description: 'Lowest risk borrowers with excellent credit and strong sales',
          minRiskScore: '80.00',
          maxRiskScore: '100.00',
          approvalRate: '0.9500', // 95%
          maxLoanMultiplier: '2.50', // 2.5x monthly revenue
          maxAbsoluteLoanLimit: '50000.00',
          interestRateMin: '0.0800', // 8% APR
          interestRateMax: '0.1200', // 12% APR
          termDaysMin: 30,
          termDaysMax: 90,
          requiredKycLevel: 'intermediate' as const,
          minBusinessTenure: 6,
          requiresCollateral: false,
          autoApprovalEnabled: true
        },
        {
          cohort: 'B' as const,
          name: 'Good',
          description: 'Good credit borrowers with solid sales performance',
          minRiskScore: '65.00',
          maxRiskScore: '79.99',
          approvalRate: '0.8500', // 85%
          maxLoanMultiplier: '2.00',
          maxAbsoluteLoanLimit: '30000.00',
          interestRateMin: '0.1200', // 12% APR
          interestRateMax: '0.1600', // 16% APR
          termDaysMin: 30,
          termDaysMax: 60,
          requiredKycLevel: 'basic' as const,
          minBusinessTenure: 3,
          requiresCollateral: false,
          autoApprovalEnabled: true
        },
        {
          cohort: 'C' as const,
          name: 'Fair',
          description: 'Moderate risk borrowers requiring careful assessment',
          minRiskScore: '45.00',
          maxRiskScore: '64.99',
          approvalRate: '0.6500', // 65%
          maxLoanMultiplier: '1.50',
          maxAbsoluteLoanLimit: '15000.00',
          interestRateMin: '0.1600', // 16% APR
          interestRateMax: '0.2200', // 22% APR
          termDaysMin: 30,
          termDaysMax: 45,
          requiredKycLevel: 'basic' as const,
          minBusinessTenure: 1,
          requiresCollateral: false,
          autoApprovalEnabled: false
        },
        {
          cohort: 'D' as const,
          name: 'High Risk',
          description: 'High risk borrowers requiring manual review and collateral',
          minRiskScore: '0.00',
          maxRiskScore: '44.99',
          approvalRate: '0.3500', // 35%
          maxLoanMultiplier: '1.00',
          maxAbsoluteLoanLimit: '5000.00',
          interestRateMin: '0.2200', // 22% APR
          interestRateMax: '0.3000', // 30% APR
          termDaysMin: 30,
          termDaysMax: 30,
          requiredKycLevel: 'basic' as const,
          minBusinessTenure: 0,
          requiresCollateral: true,
          autoApprovalEnabled: false
        }
      ];

      for (const policy of defaultPolicies) {
        await storage.createCohortPolicy(policy);
      }
      console.log('✓ Default cohort policies initialized');
    }
  } catch (error) {
    console.error('Failed to initialize cohort policies:', error);
  }
};

export async function registerRoutes(app: Express): Promise<Server> {
  // Initialize cohort policies on startup
  initializeCohortPolicies();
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

  // Get current user info (for Flutter app)
  app.get("/api/auth/me", authenticateToken, async (req, res) => {
    try {
      const user = await storage.getUser(req.user!.userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      res.json({
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
      });
    } catch (error) {
      console.error("Error fetching current user:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Shop owner registration (user + shop creation)
  app.post("/api/auth/register-shop-owner", async (req, res) => {
    try {
      const { user: userData, shop: shopData } = req.body;

      // Validate user data
      const validatedUserData = insertUserSchema.parse({
        ...userData,
        role: 'business_owner' // Business owner registration
      });

      // Validate shop data
      const validatedShopData = insertShopSchema.parse(shopData);

      // Check if user already exists
      const existingUser = await storage.getUserByUsername(validatedUserData.username);
      if (existingUser) {
        return res.status(409).json({ message: "Username already exists" });
      }

      const existingEmail = await storage.getUserByEmail(validatedUserData.email);
      if (existingEmail) {
        return res.status(409).json({ message: "Email already exists" });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(validatedUserData.password, 10);

      // Create user
      const user = await storage.createUser({
        ...validatedUserData,
        password: hashedPassword
      });

      // Create shop for the user
      const shop = await storage.createShop({
        ...validatedShopData,
        ownerId: user.id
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
        },
        shop: {
          id: shop.id,
          name: shop.name,
          description: shop.description,
          address: shop.address,
          city: shop.city,
          country: shop.country,
          phone: shop.phone,
          status: shop.status
        }
      });
    } catch (error) {
      console.error('Shop registration error:', error);
      res.status(400).json({ message: "Invalid request data" });
    }
  });

  // Agent endpoint to create shop owner + shop with auto-generated password
  app.post("/api/agent/create-shop-owner", authenticateToken, async (req, res) => {
    try {
      // Only agents can use this endpoint
      if (req.user?.role !== 'agent') {
        return res.status(403).json({ message: "Only agents can create shop owners" });
      }

      const { user: userData, shop: shopData } = req.body;

      // Auto-generate password instead of requiring it
      const generatedPassword = Math.random().toString(36).substring(2, 12) + Math.random().toString(36).substring(2, 4).toUpperCase();
      
      // Validate user data (excluding password since we generate it)
      const validatedUserData = insertUserSchema.parse({
        ...userData,
        password: generatedPassword,
        role: 'shop_owner'
      });

      // Validate shop data (exclude ownerId since we set it programmatically)
      const validatedShopData = insertShopSchema.omit({ ownerId: true }).parse(shopData);

      // Check if user already exists
      const existingUser = await storage.getUserByUsername(validatedUserData.username);
      if (existingUser) {
        return res.status(409).json({ message: "Username already exists" });
      }

      const existingEmail = await storage.getUserByEmail(validatedUserData.email);
      if (existingEmail) {
        return res.status(409).json({ message: "Email already exists" });
      }

      // Hash the generated password
      const hashedPassword = await bcrypt.hash(generatedPassword, 10);

      // Create user
      const user = await storage.createUser({
        ...validatedUserData,
        password: hashedPassword
      });

      // Create shop for the user and record which agent created it
      const shop = await storage.createShop({
        ...validatedShopData,
        ownerId: user.id,
        createdByAgent: req.user.id // Record which agent created this shop
      });

      // Return the generated credentials to the agent
      res.status(201).json({ 
        user: { 
          id: user.id, 
          username: user.username, 
          email: user.email, 
          role: user.role,
          firstName: user.firstName,
          lastName: user.lastName
        },
        shop: {
          id: shop.id,
          name: shop.name,
          description: shop.description,
          address: shop.address,
          city: shop.city,
          country: shop.country,
          phone: shop.phone,
          status: shop.status
        },
        generatedCredentials: {
          username: user.username,
          password: generatedPassword // Return the plain password for the agent to share
        }
      });
    } catch (error) {
      console.error('Agent shop owner creation error:', error);
      if (error instanceof Error) {
        res.status(400).json({ message: "Invalid request data", details: error.message });
      } else {
        res.status(400).json({ message: "Invalid request data" });
      }
    }
  });

  // Create new branch (shop owners and admins) with auto-generated credentials
  app.post("/api/branches", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      const branchData = insertBranchSchema.parse(req.body);

      // For business owners, automatically use their shop
      let shopId = branchData.shopId;
      if (userRole === 'business_owner') {
        const userShops = await storage.getShopsByOwner(userId);
        if (userShops.length === 0) {
          return res.status(400).json({ message: "No shop found for this business owner" });
        }
        shopId = userShops[0].id; // Use the business owner's shop
      } else if (userRole !== 'admin') {
        // For other roles, check shop access
        const userShops = await storage.getShopsByOwner(userId);
        const hasAccess = userShops.some(shop => shop.id === branchData.shopId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      // Ensure shopId is set for validation
      if (!shopId) {
        return res.status(400).json({ message: "Shop ID is required" });
      }

      // Generate branch login credentials
      const credentials = generateBranchCredentials(branchData.name);
      const hashedPassword = await bcrypt.hash(credentials.password, 10);

      // Create branch manager user account
      const managerUser = await storage.createUser({
        username: credentials.username,
        email: `${credentials.username}@branch.local`,
        password: hashedPassword,
        role: 'branch_manager',
        firstName: 'Branch',
        lastName: 'Manager',
        phone: branchData.phone || null,
      });

      // Create branch with manager reference and credentials
      const branchWithCredentials = {
        ...branchData,
        shopId, // Use the determined shopId
        managerId: managerUser.id,
        managerUsername: credentials.username,
        managerPassword: hashedPassword,
      };

      const branch = await storage.createBranch(branchWithCredentials);

      // Return branch with login credentials (only shown once)
      res.status(201).json({
        ...branch,
        loginCredentials: {
          username: credentials.username,
          password: credentials.password, // Return plain text password only once
          message: "Save these credentials - they won't be shown again!"
        }
      });
    } catch (error) {
      console.error("Error creating branch:", error);
      res.status(400).json({ message: "Invalid request data" });
    }
  });

  // Update branch
  app.put("/api/branches/:id", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.id;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      const updateData = insertBranchSchema.partial().parse(req.body);

      const existingBranch = await storage.getBranchById(branchId);
      if (!existingBranch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check permissions
      if (userRole !== 'admin') {
        const userShops = await storage.getShopsByOwner(userId);
        const hasAccess = userShops.some(shop => shop.id === existingBranch.shopId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      const branch = await storage.updateBranch(branchId, updateData);
      res.json(branch);
    } catch (error) {
      console.error("Error updating branch:", error);
      res.status(400).json({ message: "Invalid request data" });
    }
  });

  // Delete branch
  app.delete("/api/branches/:id", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.id;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      const existingBranch = await storage.getBranchById(branchId);
      if (!existingBranch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check permissions
      if (userRole !== 'admin') {
        const userShops = await storage.getShopsByOwner(userId);
        const hasAccess = userShops.some(shop => shop.id === existingBranch.shopId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      await storage.deleteBranch(branchId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting branch:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Reset branch credentials endpoint
  app.post("/api/branches/:id/reset-credentials", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.id;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      const existingBranch = await storage.getBranchById(branchId);
      if (!existingBranch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check permissions
      if (userRole !== 'admin') {
        const userShops = await storage.getShopsByOwner(userId);
        const hasAccess = userShops.some(shop => shop.id === existingBranch.shopId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      // Generate new credentials
      const newCredentials = generateBranchCredentials(existingBranch.name);
      const hashedPassword = await bcrypt.hash(newCredentials.password, 10);

      // Update the existing manager user
      if (existingBranch.managerId) {
        await storage.updateUser(existingBranch.managerId, {
          username: newCredentials.username,
          password: hashedPassword,
          email: `${newCredentials.username}@branch.local`
        });
      }

      // Update branch with new credentials
      await storage.updateBranch(branchId, {
        managerUsername: newCredentials.username,
        managerPassword: hashedPassword
      });

      // Return new credentials
      res.json({
        message: "Credentials reset successfully",
        credentials: {
          username: newCredentials.username,
          password: newCredentials.password
        }
      });
    } catch (error) {
      console.error("Error resetting branch credentials:", error);
      res.status(500).json({ message: "Failed to reset credentials" });
    }
  });

  // Get branch analytics
  app.get("/api/branches/:id/analytics", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.id;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      const branch = await storage.getBranchById(branchId);
      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check permissions
      if (userRole !== 'admin') {
        const userShops = await storage.getShopsByOwner(userId);
        const hasAccess = userShops.some(shop => shop.id === branch.shopId);
        if (!hasAccess && branch.managerId !== userId) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      const analytics = await storage.getBranchAnalytics(branchId);
      res.json(analytics);
    } catch (error) {
      console.error("Error fetching branch analytics:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // BRANCHSTAFF MANAGEMENT

  // Create branch staff (branch managers and cashiers)
  app.post("/api/branches/:id/staff", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.id;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      const { user: userData, role: staffRole } = req.body;

      // Validate staff role
      if (!['branch_manager', 'cashier'].includes(staffRole)) {
        return res.status(400).json({ message: "Invalid staff role" });
      }

      const branch = await storage.getBranchById(branchId);
      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check permissions (shop owners and admins can create staff)
      if (userRole !== 'admin') {
        const userShops = await storage.getShopsByOwner(userId);
        const hasAccess = userShops.some(shop => shop.id === branch.shopId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      // Validate user data
      const validatedUserData = insertUserSchema.parse({
        ...userData,
        role: staffRole
      });

      // Check if user already exists
      const existingUser = await storage.getUserByUsername(validatedUserData.username);
      if (existingUser) {
        return res.status(409).json({ message: "Username already exists" });
      }

      const existingEmail = await storage.getUserByEmail(validatedUserData.email);
      if (existingEmail) {
        return res.status(409).json({ message: "Email already exists" });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(validatedUserData.password, 10);

      // Create staff user
      const staff = await storage.createUser({
        ...validatedUserData,
        password: hashedPassword
      });

      // If branch manager, update branch managerId
      if (staffRole === 'branch_manager') {
        await storage.updateBranch(branchId, { managerId: staff.id });
      }

      res.status(201).json({
        user: {
          id: staff.id,
          username: staff.username,
          email: staff.email,
          role: staff.role,
          firstName: staff.firstName,
          lastName: staff.lastName
        }
      });
    } catch (error) {
      console.error("Error creating branch staff:", error);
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

      if (req.user?.role === 'admin' || req.user?.role === 'agent') {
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

      // Set owner to current user if shop_owner
      if (req.user?.role === 'shop_owner') {
        shopData.ownerId = req.user!.userId;
      }
      
      // Agents can create shops for other users (must specify ownerId)
      if (req.user?.role === 'agent' && !shopData.ownerId) {
        return res.status(400).json({ message: "Agent must specify shop owner ID" });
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
      const userId = req.user!.userId;
      const userRole = req.user!.role;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const shopId = req.query.shopId as string;

      let result;

      if (shopId) {
        // Check authorization for specific shop transactions
        let hasAccess = false;

        if (userRole === 'admin') {
          hasAccess = true;
        } else if (userRole === 'business_owner') {
          const shop = await storage.getShop(shopId);
          hasAccess = shop && shop.ownerId === userId;
        } else if (userRole === 'branch_manager' || userRole === 'cashier') {
          const branches = await storage.getBranchesByManager(userId);
          hasAccess = branches.some(branch => branch.shopId === shopId);
        }

        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }

        result = await storage.getShopTransactions(shopId, page, limit);
      } else {
        // No specific shopId provided - return user's accessible transactions
        if (userRole === 'admin') {
          result = await storage.getAllTransactions(page, limit);
        } else if (userRole === 'business_owner') {
          // For business owners, get transactions from their shops
          const shops = await storage.getShopsByOwner(userId);
          if (shops.length === 0) {
            return res.status(404).json({ message: "No shop found" });
          }
          result = await storage.getShopTransactions(shops[0].id, page, limit);
        } else if (userRole === 'branch_manager' || userRole === 'cashier') {
          // For branch staff, get transactions from their branch's shop
          const branches = await storage.getBranchesByManager(userId);
          if (branches.length === 0) {
            return res.status(404).json({ message: "No branch found for user" });
          }
          result = await storage.getShopTransactions(branches[0].shopId, page, limit);
        } else {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      res.json(result);
    } catch (error) {
      console.error("Error fetching transactions:", error);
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
      if (!['admin', 'shop_owner', 'business_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const status = req.query.status as string;
      const searchTerm = req.query.search as string;

      let loans;
      if (req.user?.role === 'admin') {
        // Admins see all loans
        loans = await storage.getAllLoans(status, page, limit);
      } else {
        // Shop owners see only their loans
        const shops = await storage.getShopsByOwner(req.user.userId);
        if (shops.length === 0) {
          return res.json({ loans: [], total: 0, page, totalPages: 0 });
        }
        const shopId = shops[0].id;
        loans = await storage.getShopLoans(shopId);
      }

      res.json(loans);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch loans" });
    }
  });

  app.post("/api/loans", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const loanData = insertLoanSchema.parse(req.body);

      // Verify shop exists
      const shop = await storage.getShop(loanData.shopId);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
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

  // Update product
  app.put("/api/shops/:shopId/products/:productId", authenticateToken, async (req, res) => {
    try {
      // Verify shop access
      const shop = await storage.getShop(req.params.shopId);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      if (req.user?.role !== 'admin' && shop.ownerId !== req.user?.userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Verify product belongs to shop
      const product = await storage.getProduct(req.params.productId);
      if (!product || product.shopId !== req.params.shopId) {
        return res.status(404).json({ message: "Product not found" });
      }

      const updates = insertProductSchema.partial().parse(req.body);
      const updatedProduct = await storage.updateProduct(req.params.productId, updates);
      res.json(updatedProduct);
    } catch (error) {
      res.status(400).json({ message: "Invalid update data" });
    }
  });

  // Delete product (soft delete)
  app.delete("/api/shops/:shopId/products/:productId", authenticateToken, async (req, res) => {
    try {
      // Verify shop access
      const shop = await storage.getShop(req.params.shopId);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      if (req.user?.role !== 'admin' && shop.ownerId !== req.user?.userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Verify product belongs to shop
      const product = await storage.getProduct(req.params.productId);
      if (!product || product.shopId !== req.params.shopId) {
        return res.status(404).json({ message: "Product not found" });
      }

      await storage.deleteProduct(req.params.productId);
      res.json({ message: "Product deleted successfully" });
    } catch (error) {
      res.status(500).json({ message: "Failed to delete product" });
    }
  });

  // Shop-scoped products endpoint for easy access
  app.get("/api/products", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Get shop owned by user
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const products = await storage.getShopProducts(shop.id);
      res.json(products);
    } catch (error) {
      console.error("Error fetching products:", error);
      res.status(500).json({ message: "Failed to fetch products" });
    }
  });

  app.post("/api/products", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Get shop owned by user
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const productData = insertProductSchema.parse(req.body);
      productData.shopId = shop.id;

      const product = await storage.createProduct(productData);
      res.status(201).json(product);
    } catch (error) {
      console.error("Error creating product:", error);
      res.status(400).json({ message: "Invalid product data" });
    }
  });

  app.put("/api/products/:id", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Get shop owned by user
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];

      // Verify product belongs to shop
      const product = await storage.getProduct(req.params.id);
      if (!product || product.shopId !== shop.id) {
        return res.status(404).json({ message: "Product not found" });
      }

      const updates = insertProductSchema.partial().parse(req.body);
      const updatedProduct = await storage.updateProduct(req.params.id, updates);
      res.json(updatedProduct);
    } catch (error) {
      console.error("Error updating product:", error);
      res.status(400).json({ message: "Invalid product data" });
    }
  });

  app.delete("/api/products/:id", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Get shop owned by user
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];

      // Verify product belongs to shop
      const product = await storage.getProduct(req.params.id);
      if (!product || product.shopId !== shop.id) {
        return res.status(404).json({ message: "Product not found" });
      }

      await storage.deleteProduct(req.params.id);
      res.json({ message: "Product deleted successfully" });
    } catch (error) {
      console.error("Error deleting product:", error);
      res.status(500).json({ message: "Failed to delete product" });
    }
  });

  // Shop-scoped expenses endpoint
  app.get("/api/expenses", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      if (!['business_owner', 'branch_manager', 'cashier'].includes(userRole)) {
        return res.status(403).json({ message: "Access denied" });
      }

      let shopId;

      if (userRole === 'branch_manager' || userRole === 'cashier') {
        // For branch staff, find their branch and get the shop
        const branches = await storage.getBranchesByManager(userId);
        if (branches.length === 0) {
          return res.status(404).json({ message: "No branch found for user" });
        }
        shopId = branches[0].shopId;
      } else if (userRole === 'business_owner') {
        // For business owners, get their own shop
        const shops = await storage.getShopsByOwner(userId);
        if (shops.length === 0) {
          return res.status(404).json({ message: "No shop found for user" });
        }
        shopId = shops[0].id;
      }

      const expenses = await storage.getShopExpenses(shopId);
      res.json({ expenses });
    } catch (error) {
      console.error("Error fetching expenses:", error);
      res.status(500).json({ message: "Failed to fetch expenses" });
    }
  });

  app.post("/api/expenses", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      if (!['business_owner', 'branch_manager', 'cashier'].includes(userRole)) {
        return res.status(403).json({ message: "Access denied" });
      }

      let shopId;

      if (userRole === 'branch_manager' || userRole === 'cashier') {
        // For branch staff, find their branch and get the shop
        const branches = await storage.getBranchesByManager(userId);
        if (branches.length === 0) {
          return res.status(404).json({ message: "No branch found for user" });
        }
        shopId = branches[0].shopId;
      } else if (userRole === 'business_owner') {
        // For business owners, get their own shop
        const shops = await storage.getShopsByOwner(userId);
        if (shops.length === 0) {
          return res.status(404).json({ message: "No shop found for user" });
        }
        shopId = shops[0].id;
      }

      const expenseData = insertExpenseSchema.parse(req.body);
      expenseData.shopId = shopId;

      const expense = await storage.createExpense(expenseData);
      res.status(201).json(expense);
    } catch (error) {
      console.error("Error creating expense:", error);
      res.status(400).json({ message: "Invalid expense data" });
    }
  });

  app.delete("/api/expenses/:id", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      if (!['business_owner', 'branch_manager', 'cashier'].includes(userRole)) {
        return res.status(403).json({ message: "Access denied" });
      }

      let shopId;

      if (userRole === 'branch_manager' || userRole === 'cashier') {
        // For branch staff, find their branch and get the shop
        const branches = await storage.getBranchesByManager(userId);
        if (branches.length === 0) {
          return res.status(404).json({ message: "No branch found for user" });
        }
        shopId = branches[0].shopId;
      } else if (userRole === 'business_owner') {
        // For business owners, get their own shop
        const shops = await storage.getShopsByOwner(userId);
        if (shops.length === 0) {
          return res.status(404).json({ message: "No shop found for user" });
        }
        shopId = shops[0].id;
      }

      // Verify expense belongs to shop
      const expense = await storage.getExpense(req.params.id);
      if (!expense || expense.shopId !== shopId) {
        return res.status(404).json({ message: "Expense not found" });
      }

      await storage.deleteExpense(req.params.id);
      res.json({ message: "Expense deleted successfully" });
    } catch (error) {
      console.error("Error deleting expense:", error);
      res.status(500).json({ message: "Failed to delete expense" });
    }
  });

  // Get current user's branch info (for Flutter app)
  app.get("/api/branch/current", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      if (!['branch_manager', 'cashier'].includes(userRole)) {
        return res.status(403).json({ message: "Access denied - branch staff only" });
      }

      const branches = await storage.getBranchesByManager(userId);
      if (branches.length === 0) {
        return res.status(404).json({ message: "No branch found for user" });
      }

      const branch = branches[0];
      res.json({
        id: branch.id,
        name: branch.name,
        address: branch.address,
        phone: branch.phone,
        shopId: branch.shopId,
        status: branch.status,
        monthlyTarget: branch.monthlyTarget,
        managerId: branch.managerId
      });
    } catch (error) {
      console.error("Error fetching current branch:", error);
      res.status(500).json({ message: "Failed to fetch branch info" });
    }
  });

  // Profit analytics endpoint
  app.get("/api/analytics/profit", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Get shop owned by user
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const period = req.query.period as string || 'month';

      // Calculate date range based on period
      const endDate = new Date();
      const startDate = new Date();

      switch (period) {
        case 'week':
          startDate.setDate(endDate.getDate() - 7);
          break;
        case 'month':
          startDate.setMonth(endDate.getMonth() - 1);
          break;
        case 'year':
          startDate.setFullYear(endDate.getFullYear() - 1);
          break;
        default:
          startDate.setMonth(endDate.getMonth() - 1);
      }

      // Get transactions and expenses for the period
      const transactions = await storage.getShopTransactions(shop.id, 1, 10000);
      const expenses = await storage.getShopExpenses(shop.id);

      // Filter by date range
      const periodTransactions = transactions.transactions.filter(t => {
        const transactionDate = new Date(t.createdAt);
        return transactionDate >= startDate && transactionDate <= endDate && t.status === 'completed';
      });

      const periodExpenses = expenses.filter(e => {
        const expenseDate = new Date(e.createdAt);
        return expenseDate >= startDate && expenseDate <= endDate;
      });

      // Calculate revenue
      const totalRevenue = periodTransactions
        .filter(t => t.type === 'sale')
        .reduce((sum, t) => sum + Number(t.amount), 0);

      // Calculate expenses by category
      const expensesByCategory: Record<string, number> = {};
      let totalExpenses = 0;

      periodExpenses.forEach(expense => {
        const amount = Number(expense.amount);
        totalExpenses += amount;
        expensesByCategory[expense.category] = (expensesByCategory[expense.category] || 0) + amount;
      });

      // Calculate gross profit estimate (could be enhanced with actual product costs)
      const grossProfit = totalRevenue * 0.4; // Assuming 40% gross margin
      const netProfit = totalRevenue - totalExpenses;
      const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

      const analytics = {
        period,
        totalRevenue,
        totalExpenses,
        grossProfit,
        netProfit,
        profitMargin,
        expensesByCategory,
        transactionCount: periodTransactions.length,
        expenseCount: periodExpenses.length
      };

      res.json(analytics);
    } catch (error) {
      console.error("Error fetching profit analytics:", error);
      res.status(500).json({ message: "Failed to fetch profit analytics" });
    }
  });

  // Shop Dashboard Routes (for shop owners)
  app.get("/api/shop/metrics", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      if (!['shop_owner', 'business_owner'].includes(userRole)) {
        return res.status(403).json({ message: "Access denied" });
      }

      // For shop owners, get their own shop
      const shops = await storage.getShopsByOwner(userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found for user" });
      }
      const shopId = shops[0].id;
      const shop = shops[0];

      const transactions = await storage.getShopTransactions(shopId, 1, 1000);

      // Calculate metrics
      const totalSales = transactions.transactions
        .filter(t => t.type === 'sale' && t.status === 'completed')
        .reduce((sum, t) => sum + Number(t.amount), 0);

      const todaySales = transactions.transactions
        .filter(t => {
          const today = new Date();
          const transactionDate = new Date(t.createdAt);
          return t.type === 'sale' && t.status === 'completed' &&
            transactionDate.toDateString() === today.toDateString();
        })
        .reduce((sum, t) => sum + Number(t.amount), 0);

      const completedTransactions = transactions.transactions.filter(t => t.status === 'completed');
      const averageOrderValue = completedTransactions.length > 0 
        ? totalSales / completedTransactions.length 
        : 0;

      // Get customer count (unique customer IDs)
      const uniqueCustomers = new Set(
        transactions.transactions
          .filter(t => t.customerId)
          .map(t => t.customerId)
      ).size;

      // Calculate repeat customer rate
      const customerTransactionCounts = {};
      transactions.transactions
        .filter(t => t.customerId)
        .forEach(t => {
          customerTransactionCounts[t.customerId!] = (customerTransactionCounts[t.customerId!] || 0) + 1;
        });

      const repeatCustomers = Object.values(customerTransactionCounts).filter(count => (count as number) > 1).length;
      const repeatCustomerRate = uniqueCustomers > 0 ? Math.round((repeatCustomers / uniqueCustomers) * 100) : 0;

      // Find peak hour
      const hourCounts = {};
      transactions.transactions.forEach(t => {
        const hour = new Date(t.createdAt).getHours();
        hourCounts[hour] = (hourCounts[hour] || 0) + 1;
      });

      const peakHour = Object.entries(hourCounts).reduce((a, b) => 
        hourCounts[a[0]] > hourCounts[b[0]] ? a : b, [0, 0]
      )[0];
      const topSellingHour = `${peakHour}:00`;

      const metrics = {
        totalSales: totalSales.toString(),
        todaySales: todaySales.toString(),
        monthlyTarget: shop.monthlyTarget || "10000",
        targetProgress: Math.round((todaySales / Number(shop.monthlyTarget || 10000)) * 100),
        creditUsed: shop.currentDebt || "0",
        creditLimit: shop.creditLimit || "5000",
        pendingPayments: "0",
        transactionCount: completedTransactions.length,
        averageOrderValue: averageOrderValue.toString(),
        customerCount: uniqueCustomers,
        repeatCustomerRate,
        topSellingHour
      };

      res.json(metrics);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch shop metrics" });
    }
  });

  // Get products for current user's shop (for Flutter app)
  app.get("/api/shop/products", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      if (!['shop_owner', 'business_owner'].includes(userRole)) {
        return res.status(403).json({ message: "Access denied" });
      }

      // For shop owners, get their own shop
      const shops = await storage.getShopsByOwner(userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found for user" });
      }
      const shopId = shops[0].id;

      const products = await storage.getShopProducts(shopId);
      res.json(products);
    } catch (error) {
      console.error("Error fetching shop products:", error);
      res.status(500).json({ message: "Failed to fetch products" });
    }
  });

  // Get transactions for current user's shop (for Flutter app)
  app.get("/api/shop/transactions", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;

      let shopId;

      if (userRole === 'branch_manager' || userRole === 'cashier') {
        // For branch staff, find their branch and get the shop
        const branches = await storage.getBranchesByManager(userId);
        if (branches.length === 0) {
          return res.status(404).json({ message: "No branch found for user" });
        }
        shopId = branches[0].shopId;
      } else if (userRole === 'business_owner') {
        // For business owners, get their own shop
        const shops = await storage.getShopsByOwner(userId);
        if (shops.length === 0) {
          return res.status(404).json({ message: "No shop found for user" });
        }
        shopId = shops[0].id;
      } else {
        return res.status(403).json({ message: "Access denied" });
      }

      const result = await storage.getShopTransactions(shopId, page, limit);
      res.json(result);
    } catch (error) {
      console.error("Error fetching shop transactions:", error);
      res.status(500).json({ message: "Failed to fetch transactions" });
    }
  });

  // Create product for current user's shop (for Flutter app)
  app.post("/api/shop/products", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;
      const productData = insertProductSchema.parse(req.body);

      let shopId;

      if (userRole === 'branch_manager' || userRole === 'cashier') {
        // For branch staff, find their branch and get the shop
        const branches = await storage.getBranchesByManager(userId);
        if (branches.length === 0) {
          return res.status(404).json({ message: "No branch found for user" });
        }
        shopId = branches[0].shopId;
      } else if (userRole === 'business_owner') {
        // For business owners, get their own shop
        const shops = await storage.getShopsByOwner(userId);
        if (shops.length === 0) {
          return res.status(404).json({ message: "No shop found for user" });
        }
        shopId = shops[0].id;
      } else {
        return res.status(403).json({ message: "Access denied" });
      }

      // Add shopId to product data
      const productWithShop = { ...productData, shopId };
      const product = await storage.createProduct(productWithShop);
      res.status(201).json(product);
    } catch (error) {
      console.error("Error creating product:", error);
      res.status(400).json({ message: "Failed to create product" });
    }
  });

  // Update product for current user's shop (for Flutter app)
  app.put("/api/shop/products/:id", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;
      const productId = req.params.id;
      const updateData = insertProductSchema.partial().parse(req.body);

      // Check if product exists and user has access
      const existingProduct = await storage.getProduct(productId);
      if (!existingProduct) {
        return res.status(404).json({ message: "Product not found" });
      }

      let hasAccess = false;

      if (userRole === 'branch_manager' || userRole === 'cashier') {
        // For branch staff, check if product belongs to their shop
        const branches = await storage.getBranchesByManager(userId);
        hasAccess = branches.some(branch => branch.shopId === existingProduct.shopId);
      } else if (userRole === 'business_owner') {
        // For business owners, check if they own the shop
        const shops = await storage.getShopsByOwner(userId);
        hasAccess = shops.some(shop => shop.id === existingProduct.shopId);
      }

      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }

      const product = await storage.updateProduct(productId, updateData);
      res.json(product);
    } catch (error) {
      console.error("Error updating product:", error);
      res.status(400).json({ message: "Failed to update product" });
    }
  });

  // Delete product for current user's shop (for Flutter app)
  app.delete("/api/shop/products/:id", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;
      const productId = req.params.id;

      // Check if product exists and user has access
      const existingProduct = await storage.getProduct(productId);
      if (!existingProduct) {
        return res.status(404).json({ message: "Product not found" });
      }

      let hasAccess = false;

      if (userRole === 'branch_manager' || userRole === 'cashier') {
        // For branch staff, check if product belongs to their shop
        const branches = await storage.getBranchesByManager(userId);
        hasAccess = branches.some(branch => branch.shopId === existingProduct.shopId);
      } else if (userRole === 'business_owner') {
        // For business owners, check if they own the shop
        const shops = await storage.getShopsByOwner(userId);
        hasAccess = shops.some(shop => shop.id === existingProduct.shopId);
      }

      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }

      await storage.deleteProduct(productId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting product:", error);
      res.status(500).json({ message: "Failed to delete product" });
    }
  });

  app.get("/api/shop/sales", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const days = parseInt(req.query.days as string) || 7;
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const transactions = await storage.getShopTransactions(shop.id, 1, 1000);

      // Group sales by date
      const salesByDate = {};
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      transactions.transactions
        .filter(t => t.type === 'sale' && t.status === 'completed' && new Date(t.createdAt) >= startDate)
        .forEach(t => {
          const date = new Date(t.createdAt).toISOString().split('T')[0];
          salesByDate[date] = (salesByDate[date] || 0) + Number(t.amount);
        });

      const salesData = Object.entries(salesByDate)
        .map(([date, sales]) => ({ date, sales }))
        .sort((a, b) => a.date.localeCompare(b.date));

      res.json(salesData);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch sales data" });
    }
  });

  app.get("/api/shop/transactions/recent", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const limit = parseInt(req.query.limit as string) || 5;
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const transactions = await storage.getShopTransactions(shop.id, 1, limit);

      res.json(transactions.transactions);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch recent transactions" });
    }
  });

  app.get("/api/shop/loan-status", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const loans = await storage.getShopLoans(shop.id);
      const activeLoan = loans.find(l => l.status === 'active');

      res.json(activeLoan || null);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch loan status" });
    }
  });

  app.get("/api/shop/loan-eligibility", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const eligibility = await loanEngine.assessLoanEligibility(shop.id);

      res.json(eligibility);
    } catch (error) {
      res.status(500).json({ message: "Failed to assess loan eligibility" });
    }
  });

  app.get("/api/shop/top-products", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const days = parseInt(req.query.days as string) || 7;
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const products = await storage.getShopProducts(shop.id);
      const transactions = await storage.getShopTransactions(shop.id, 1, 1000);

      // Calculate product sales for the period
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const productSales = {};
      transactions.transactions
        .filter(t => t.type === 'sale' && t.status === 'completed' && new Date(t.createdAt) >= startDate)
        .forEach(t => {
          if (t.productId) {
            if (!productSales[t.productId]) {
              productSales[t.productId] = { sales: 0, quantity: 0 };
            }
            productSales[t.productId].sales += Number(t.amount);
            productSales[t.productId].quantity += t.quantity || 1;
          }
        });

      const topProducts = products
        .map(product => ({
          id: product.id,
          name: product.name,
          category: product.category,
          sales: (productSales[product.id]?.sales || 0).toString(),
          quantity: productSales[product.id]?.quantity || 0
        }))
        .sort((a, b) => Number(b.sales) - Number(a.sales))
        .slice(0, 5);

      res.json({ products: topProducts });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch top products" });
    }
  });

  app.get("/api/shop/customer-insights", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const days = parseInt(req.query.days as string) || 7;
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const transactions = await storage.getShopTransactions(shop.id, 1, 1000);

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const recentTransactions = transactions.transactions.filter(t => 
        new Date(t.createdAt) >= startDate && t.customerId
      );

      const allCustomers = new Set(transactions.transactions.filter(t => t.customerId).map(t => t.customerId));
      const recentCustomers = new Set(recentTransactions.map(t => t.customerId));

      const totalCustomers = allCustomers.size;
      const newCustomers = recentCustomers.size;
      const returningCustomers = totalCustomers - newCustomers;

      const totalSpend = recentTransactions.reduce((sum, t) => sum + Number(t.amount), 0);
      const averageSpend = recentCustomers.size > 0 ? (totalSpend / recentCustomers.size).toString() : "0";

      const insights = {
        totalCustomers,
        newCustomers,
        returningCustomers,
        averageSpend
      };

      res.json(insights);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch customer insights" });
    }
  });

  app.get("/api/shop/hourly-sales", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const transactions = await storage.getShopTransactions(shop.id, 1, 1000);

      // Group by hour
      const hourlyData = {};
      for (let hour = 0; hour < 24; hour++) {
        hourlyData[hour] = { sales: 0, transactions: 0 };
      }

      transactions.transactions
        .filter(t => t.type === 'sale' && t.status === 'completed')
        .forEach(t => {
          const hour = new Date(t.createdAt).getHours();
          hourlyData[hour].sales += Number(t.amount);
          hourlyData[hour].transactions += 1;
        });

      const result = Object.entries(hourlyData).map(([hour, data]) => ({
        hour: `${hour.padStart(2, '0')}:00`,
        sales: (data as any).sales,
        transactions: (data as any).transactions
      }));

      res.json(result);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch hourly sales data" });
    }
  });

  app.get("/api/shop/payment-methods", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const days = parseInt(req.query.days as string) || 7;
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const transactions = await storage.getShopTransactions(shop.id, 1, 1000);

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const paymentMethods = {};
      let totalValue = 0;

      transactions.transactions
        .filter(t => t.status === 'completed' && new Date(t.createdAt) >= startDate)
        .forEach(t => {
          const method = t.paymentMethod || 'cash';
          paymentMethods[method] = (paymentMethods[method] || 0) + Number(t.amount);
          totalValue += Number(t.amount);
        });

      const result = Object.entries(paymentMethods).map(([method, value]) => ({
        method: method.charAt(0).toUpperCase() + method.slice(1),
        value: value as number,
        percentage: Math.round(((value as number) / totalValue) * 100)
      }));

      res.json(result);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch payment methods data" });
    }
  });

  app.get("/api/shop/loans", authenticateToken, async (req, res) => {
    try {
      if (!['business_owner', 'shop_owner'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }

      const shop = shops[0];
      const loans = await storage.getShopLoans(shop.id);

      res.json({ loans, total: loans.length });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch shop loans" });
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

  // Market configuration endpoints
  app.get("/api/markets", authenticateToken, async (req, res) => {
    try {
      // Basic market configs for demo
      const markets = [
        {
          id: '1',
          country: 'Zimbabwe',
          currency: 'USD',
          currencySymbol: '$',
          isActive: true,
          taxRate: '0.15',
          mobileMoneyProviders: ['EcoCash', 'OneMoney'],
          timeZone: 'Africa/Harare',
        },
        {
          id: '2',
          country: 'Kenya',
          currency: 'KES',
          currencySymbol: 'KSh',
          isActive: true,
          taxRate: '0.16',
          mobileMoneyProviders: ['M-Pesa', 'Airtel Money'],
          timeZone: 'Africa/Nairobi',
        }
      ];
      res.json(markets);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch markets" });
    }
  });

  app.get("/api/markets/active", async (req, res) => {
    try {
      const markets = [
        {
          id: '1',
          country: 'Zimbabwe',
          currency: 'USD',
          currencySymbol: '$',
          isActive: true,
          taxRate: '0.15',
          mobileMoneyProviders: ['EcoCash', 'OneMoney'],
          timeZone: 'Africa/Harare',
        }
      ];
      res.json(markets);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch active markets" });
    }
  });

  // Catalog sync endpoints for offline support
  app.get("/api/catalog/version", authenticateToken, async (req, res) => {
    try {
      const version = Date.now().toString();
      res.json({ version });
    } catch (error) {
      res.status(500).json({ message: "Failed to get catalog version" });
    }
  });

  app.get("/api/catalog/sync", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userShops = await storage.getShopsByOwner(userId);

      if (userShops.length === 0) {
        return res.status(403).json({ message: "No shops found for user" });
      }

      const shopId = userShops[0].id;
      const products = await storage.getShopProducts(shopId);

      // Get categories (basic list for now)
      const categories = ['Food', 'Beverages', 'Electronics', 'Clothing', 'General'];

      const version = Date.now().toString();

      res.json({
        version,
        products,
        categories,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to sync catalog" });
    }
  });

  // ========== BRANCH MANAGER PRODUCT MANAGEMENT ==========

  // Get products for a specific branch (branch manager access)
  app.get("/api/branches/:branchId/products", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.branchId;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // Get branch info to verify access
      const branch = await storage.getBranchById(branchId);
      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check permissions - branch manager must manage this branch or be admin
      if (userRole !== 'admin' && branch.managerId !== userId) {
        return res.status(403).json({ message: "Access denied - you can only manage your assigned branch" });
      }

      const products = await storage.getBranchProducts(branchId);
      res.json(products);
    } catch (error) {
      console.error("Error fetching branch products:", error);
      res.status(500).json({ message: "Failed to fetch branch products" });
    }
  });

  // Create a product for a specific branch (branch manager access)
  app.post("/api/branches/:branchId/products", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.branchId;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // Get branch info to verify access and get shop info
      const branch = await storage.getBranchById(branchId);
      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check permissions - branch manager must manage this branch or be admin
      if (userRole !== 'admin' && branch.managerId !== userId) {
        return res.status(403).json({ message: "Access denied - you can only manage your assigned branch" });
      }

      // Validate product data
      const productData = insertProductSchema.parse(req.body);

      // Set the shopId (linked to shop owner) and branchId (specific to this branch)
      productData.shopId = branch.shopId;
      productData.branchId = branchId;

      const product = await storage.createProduct(productData);
      res.status(201).json(product);
    } catch (error) {
      console.error("Error creating branch product:", error);
      if (error.name === 'ZodError') {
        res.status(400).json({ message: "Invalid product data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to create product" });
      }
    }
  });

  // Update a product in a specific branch (branch manager access)
  app.put("/api/branches/:branchId/products/:productId", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.branchId;
      const productId = req.params.productId;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // Get branch info to verify access
      const branch = await storage.getBranchById(branchId);
      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check permissions - branch manager must manage this branch or be admin
      if (userRole !== 'admin' && branch.managerId !== userId) {
        return res.status(403).json({ message: "Access denied - you can only manage your assigned branch" });
      }

      // Verify product exists and belongs to this branch
      const product = await storage.getProduct(productId);
      if (!product || product.branchId !== branchId) {
        return res.status(404).json({ message: "Product not found in this branch" });
      }

      // Validate update data
      const updates = insertProductSchema.partial().parse(req.body);

      // Prevent changing shopId or branchId
      delete updates.shopId;
      delete updates.branchId;

      const updatedProduct = await storage.updateProduct(productId, updates);
      res.json(updatedProduct);
    } catch (error) {
      console.error("Error updating branch product:", error);
      if (error.name === 'ZodError') {
        res.status(400).json({ message: "Invalid update data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to update product" });
      }
    }
  });

  // Delete a product from a specific branch (branch manager access)
  app.delete("/api/branches/:branchId/products/:productId", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.branchId;
      const productId = req.params.productId;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // Get branch info to verify access
      const branch = await storage.getBranchById(branchId);
      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check permissions - branch manager must manage this branch or be admin
      if (userRole !== 'admin' && branch.managerId !== userId) {
        return res.status(403).json({ message: "Access denied - you can only manage your assigned branch" });
      }

      // Verify product exists and belongs to this branch
      const product = await storage.getProduct(productId);
      if (!product || product.branchId !== branchId) {
        return res.status(404).json({ message: "Product not found in this branch" });
      }

      await storage.deleteProduct(productId);
      res.json({ message: "Product deleted successfully" });
    } catch (error) {
      console.error("Error deleting branch product:", error);
      res.status(500).json({ message: "Failed to delete product" });
    }
  });

  // Sync queue endpoints
  app.get("/api/sync/status", authenticateToken, async (req, res) => {
    try {
      res.json({ 
        pendingCount: 0,
        lastSync: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to get sync status" });
    }
  });

  app.post("/api/sync/batch", authenticateToken, async (req, res) => {
    try {
      const { items } = req.body;
      const results = [];

      for (const item of items) {
        try {
          let result;
          switch (item.entityType) {
            case 'transaction':
              if (item.operation === 'create') {
                result = await storage.createTransaction(item.data);
              }
              break;
            case 'product':
              if (item.operation === 'create') {
                result = await storage.createProduct(item.data);
              } else if (item.operation === 'update') {
                result = await storage.updateProduct(item.data.id, item.data);
              }
              break;
          }

          results.push({
            id: item.id,
            success: true,
            result,
          });
        } catch (error) {
          results.push({
            id: item.id,
            success: false,
            error: error.message,
          });
        }
      }

      res.json({ results });
    } catch (error) {
      res.status(500).json({ message: "Batch sync failed" });
    }
  });

  // Branch analytics endpoint
  app.get("/api/branches/:branchId/analytics", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.branchId;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // Verify branch access
      const branch = await storage.getBranch(branchId);
      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      if (userRole !== 'admin') {
        const userShops = await storage.getShopsByOwner(userId);
        const shopIds = userShops.map(shop => shop.id);
        if (!shopIds.includes(branch.shopId)) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      // Get branch transactions for analytics
      const transactions = await storage.getBranchTransactions(branchId);
      const currentMonth = new Date().getMonth() + 1;
      const currentYear = new Date().getFullYear();

      // Calculate metrics
      const totalRevenue = transactions.reduce((sum, t) => sum + Number(t.amount), 0);
      const monthlyRevenue = transactions
        .filter(t => {
          const date = new Date(t.createdAt);
          return date.getMonth() + 1 === currentMonth && date.getFullYear() === currentYear;
        })
        .reduce((sum, t) => sum + Number(t.amount), 0);

      const targetProgress = (monthlyRevenue / Number(branch.monthlyTarget)) * 100;
      const totalTransactions = transactions.length;

      res.json({
        branchId,
        branchName: branch.name,
        totalRevenue,
        monthlyRevenue,
        monthlyTarget: Number(branch.monthlyTarget),
        targetProgress: Math.min(targetProgress, 100),
        totalTransactions,
        status: branch.status,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch branch analytics" });
    }
  });


  // Single branch details endpoint
  app.get("/api/branches/:id", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.id;
      const branch = await storage.getBranchById(branchId);

      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check if user has access to this branch
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      if (userRole !== 'admin') {
        const userShops = await storage.getShopsByOwner(userId);
        const hasAccess = userShops.some(shop => shop.id === branch.shopId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      res.json(branch);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch branch details" });
    }
  });

  // Branch analytics endpoint for individual branch
  app.get("/api/branches/:id/analytics", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.id;
      const branch = await storage.getBranchById(branchId);

      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check if user has access to this branch
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      if (userRole !== 'admin') {
        const userShops = await storage.getShopsByOwner(userId);
        const hasAccess = userShops.some(shop => shop.id === branch.shopId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      const transactions = await storage.getBranchTransactions(branchId);

      const totalRevenue = transactions
        .filter(t => t.status === 'completed')
        .reduce((sum, t) => sum + Number(t.amount), 0);

      const currentMonth = new Date().getMonth() + 1;
      const currentYear = new Date().getFullYear();

      const monthlyRevenue = transactions
        .filter(t => {
          const date = new Date(t.createdAt);
          return date.getMonth() + 1 === currentMonth && 
                 date.getFullYear() === currentYear && 
                 t.status === 'completed';
        })
        .reduce((sum, t) => sum + Number(t.amount), 0);

      const targetProgress = (monthlyRevenue / Number(branch.monthlyTarget)) * 100;

      const totalTransactions = transactions.filter(t => t.status === 'completed').length;

      res.json({
        branchId,
        branchName: branch.name,
        totalRevenue,
        monthlyRevenue,
        monthlyTarget: Number(branch.monthlyTarget),
        targetProgress: Math.min(targetProgress, 100),
        totalTransactions,
        status: branch.status,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch branch analytics" });
    }
  });

  // Branch sales data endpoint for chart
  app.get("/api/branches/:id/sales", authenticateToken, async (req, res) => {
    try {
      const branchId = req.params.id;
      const days = parseInt(req.query.days as string) || 30;

      const branch = await storage.getBranchById(branchId);

      if (!branch) {
        return res.status(404).json({ message: "Branch not found" });
      }

      // Check if user has access to this branch
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      if (userRole !== 'admin') {
        const userShops = await storage.getShopsByOwner(userId);
        const hasAccess = userShops.some(shop => shop.id === branch.shopId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      const transactions = await storage.getBranchTransactions(branchId);

      // Group transactions by date
      const salesByDate: { [key: string]: { sales: number; transactions: number } } = {};
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      transactions
        .filter(t => t.status === 'completed' && new Date(t.createdAt) >= startDate)
        .forEach(t => {
          const date = new Date(t.createdAt).toISOString().split('T')[0];
          if (!salesByDate[date]) {
            salesByDate[date] = { sales: 0, transactions: 0 };
          }
          salesByDate[date].sales += Number(t.amount);
          salesByDate[date].transactions += 1;
        });

      // Convert to array format for chart
      const salesData = Object.entries(salesByDate)
        .map(([date, data]) => ({
          date,
          sales: data.sales,
          transactions: data.transactions
        }))
        .sort((a, b) => a.date.localeCompare(b.date));

      res.json(salesData);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch branch sales data" });
    }
  });


  // Branch summary analytics for all branches
  app.get("/api/branches/analytics/summary", authenticateToken, async (req, res) => {
    try {
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      let branches;
      if (userRole === 'admin') {
        branches = await storage.getAllBranches();
      } else {
        const userShops = await storage.getShopsByOwner(userId);
        if (userShops.length === 0) {
          return res.json([]);
        }

        const shopIds = userShops.map(shop => shop.id);
        branches = await storage.getBranchesByShops(shopIds);
      }

      const currentMonth = new Date().getMonth() + 1;
      const currentYear = new Date().getFullYear();

      const branchAnalytics = await Promise.all(branches.map(async (branch) => {
        const transactions = await storage.getBranchTransactions(branch.id);

        const monthlyRevenue = transactions
          .filter(t => {
            const date = new Date(t.createdAt);
            return date.getMonth() + 1 === currentMonth && date.getFullYear() === currentYear;
          })
          .reduce((sum, t) => sum + Number(t.amount), 0);

        const targetProgress = (monthlyRevenue / Number(branch.monthlyTarget)) * 100;

        return {
          id: branch.id,
          name: branch.name,
          city: branch.city,
          monthlyRevenue,
          monthlyTarget: Number(branch.monthlyTarget),
          targetProgress: Math.min(targetProgress, 100),
          status: branch.status,
        };
      }));

      res.json(branchAnalytics);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch branch analytics summary" });
    }
  });

  // Expense routes
  app.get("/api/expenses", authenticateToken, async (req, res) => {
    try {
      const { page = 1, limit = 20, shopId, branchId, category, startDate, endDate } = req.query;

      // For business owners, restrict to their shops
      if (req.user?.role === 'business_owner') {
        const userShops = await storage.getShopsByOwner(req.user.userId);
        const validShopId = userShops.find(shop => shop.id === shopId)?.id || userShops[0]?.id;

        if (!validShopId) {
          return res.status(403).json({ message: "No shop access" });
        }

        if (category) {
          const expenses = await storage.getExpensesByCategory(validShopId, category as string);
          return res.json({ expenses, total: expenses.length });
        }

        if (startDate && endDate) {
          const expenses = await storage.getExpensesByDateRange(
            validShopId,
            new Date(startDate as string),
            new Date(endDate as string)
          );
          return res.json({ expenses, total: expenses.length });
        }

        if (branchId) {
          const result = await storage.getBranchExpenses(branchId as string, Number(page), Number(limit));
          return res.json(result);
        }

        const result = await storage.getShopExpenses(validShopId, Number(page), Number(limit));
        return res.json(result);
      }

      // Admin can access all expenses
      if (shopId) {
        const result = await storage.getShopExpenses(shopId as string, Number(page), Number(limit));
        return res.json(result);
      }

      return res.status(400).json({ message: "Shop ID required" });
    } catch (error) {
      console.error("Error fetching expenses:", error);
      res.status(500).json({ message: "Failed to fetch expenses" });
    }
  });

  app.post("/api/expenses", authenticateToken, async (req, res) => {
    try {
      const expenseData = insertExpenseSchema.parse(req.body);

      // For business owners, ensure they can only create expenses for their shops
      if (req.user?.role === 'business_owner') {
        const userShops = await storage.getShopsByOwner(req.user.userId);
        const hasAccess = userShops.some(shop => shop.id === expenseData.shopId);

        if (!hasAccess) {
          return res.status(403).json({ message: "Cannot create expense for this shop" });
        }
      }

      const expense = await storage.createExpense({
        ...expenseData,
        createdBy: req.user?.userId
      });

      res.status(201).json(expense);
    } catch (error) {
      console.error("Error creating expense:", error);
      res.status(400).json({ message: "Invalid expense data" });
    }
  });

  app.put("/api/expenses/:id", authenticateToken, async (req, res) => {
    try {
      const { id } = req.params;
      const updates = insertExpenseSchema.partial().parse(req.body);

      // Check if expense exists and user has access
      const existingExpense = await storage.getExpense(id);
      if (!existingExpense) {
        return res.status(404).json({ message: "Expense not found" });
      }

      // For business owners, ensure they can only edit their shop expenses
      if (req.user?.role === 'business_owner') {
        const userShops = await storage.getShopsByOwner(req.user.userId);
        const hasAccess = userShops.some(shop => shop.id === existingExpense.shopId);

        if (!hasAccess) {
          return res.status(403).json({ message: "Cannot edit this expense" });
        }
      }

      const expense = await storage.updateExpense(id, updates);
      res.json(expense);
    } catch (error) {
      console.error("Error updating expense:", error);
      res.status(400).json({ message: "Invalid expense data" });
    }
  });

  app.delete("/api/expenses/:id", authenticateToken, async (req, res) => {
    try {
      const { id } = req.params;

      // Check if expense exists and user has access
      const existingExpense = await storage.getExpense(id);
      if (!existingExpense) {
        return res.status(404).json({ message: "Expense not found" });
      }

      // For business owners, ensure they can only delete their shop expenses
      if (req.user?.role === 'business_owner') {
        const userShops = await storage.getShopsByOwner(req.user.userId);
        const hasAccess = userShops.some(shop => shop.id === existingExpense.shopId);

        if (!hasAccess) {
          return res.status(403).json({ message: "Cannot delete this expense" });
        }
      }

      await storage.deleteExpense(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting expense:", error);
      res.status(500).json({ message: "Failed to delete expense" });
    }
  });

  // Enhanced analytics with profit calculations
  app.get("/api/analytics/profit", authenticateToken, async (req, res) => {
    try {
      const { shopId, period = 'month' } = req.query;

      // For business owners, restrict to their shops
      let targetShopId = shopId as string;
      if (req.user?.role === 'business_owner') {
        const userShops = await storage.getShopsByOwner(req.user.userId);
        targetShopId = userShops[0]?.id;

        if (!targetShopId) {
          return res.status(403).json({ message: "No shop access" });
        }
      }

      if (!targetShopId) {
        return res.status(400).json({ message: "Shop ID required" });
      }

      // Calculate date range based on period
      const endDate = new Date();
      const startDate = new Date();
      if (period === 'week') {
        startDate.setDate(endDate.getDate() - 7);
      } else if (period === 'month') {
        startDate.setMonth(endDate.getMonth() - 1);
      } else if (period === 'year') {
        startDate.setFullYear(endDate.getFullYear() - 1);
      }

      // Get transactions with sale items for profit calculation
      const { transactions } = await storage.getShopTransactions(targetShopId, 1, 1000);
      const filteredTransactions = transactions.filter(t => 
        new Date(t.createdAt) >= startDate && 
        new Date(t.createdAt) <= endDate &&
        t.type === 'sale' &&
        t.status === 'completed'
      );

      // Calculate revenue from sales
      const totalRevenue = filteredTransactions.reduce((sum, t) => sum + Number(t.amount), 0);

      // Get expenses for the period
      const expenses = await storage.getExpensesByDateRange(targetShopId, startDate, endDate);
      const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount), 0);

      // Calculate gross profit (we'll enhance this when sale items have cost data)
      const grossProfit = totalRevenue * 0.3; // Assuming 30% margin for now
      const netProfit = grossProfit - totalExpenses;

      // Group expenses by category
      const expensesByCategory = expenses.reduce((acc, expense) => {
        acc[expense.category] = (acc[expense.category] || 0) + Number(expense.amount);
        return acc;
      }, {} as Record<string, number>);

      res.json({
        period,
        totalRevenue,
        totalExpenses,
        grossProfit,
        netProfit,
        profitMargin: totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0,
        expensesByCategory,
        transactionCount: filteredTransactions.length,
        expenseCount: expenses.length
      });
    } catch (error) {
      console.error("Error calculating profit analytics:", error);
      res.status(500).json({ message: "Failed to calculate profit analytics" });
    }
  });

  // Cohort Policy Management (Admin only)
  app.get("/api/cohort-policies", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const policies = await storage.getAllCohortPolicies();
      res.json(policies);
    } catch (error) {
      console.error("Error fetching cohort policies:", error);
      res.status(500).json({ message: "Failed to fetch cohort policies" });
    }
  });

  app.post("/api/cohort-policies", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const policyData = insertCohortPolicySchema.parse(req.body);
      const policy = await storage.createCohortPolicy(policyData);
      res.status(201).json(policy);
    } catch (error) {
      console.error("Error creating cohort policy:", error);
      res.status(400).json({ message: "Invalid cohort policy data" });
    }
  });

  app.put("/api/cohort-policies/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const updates = insertCohortPolicySchema.partial().parse(req.body);
      const policy = await storage.updateCohortPolicy(id, updates);
      res.json(policy);
    } catch (error) {
      console.error("Error updating cohort policy:", error);
      res.status(400).json({ message: "Invalid cohort policy data" });
    }
  });

  app.delete("/api/cohort-policies/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteCohortPolicy(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting cohort policy:", error);
      res.status(500).json({ message: "Failed to delete cohort policy" });
    }
  });

  // Risk Assessment API
  app.post("/api/risk-assessment/:shopId", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { shopId } = req.params;
      const assessment = await riskAssessmentEngine.assessShopRisk(shopId);
      
      // Store the assessment in the database
      await storage.createRiskAssessment({
        shopId,
        riskScore: assessment.riskScore.toString(),
        cohortAssigned: assessment.cohort,
        factors: assessment.factors,
        salesLast14Days: assessment.factors.salesPerformance?.toString() || '0',
        salesLast30Days: assessment.factors.salesStability?.toString() || '0',
        salesStability: assessment.factors.salesStability?.toString() || '0',
        assessmentType: 'manual_assessment',
        assessedBy: req.user?.userId
      });

      // Update shop with new risk data
      await storage.updateShop(shopId, {
        riskScore: assessment.riskScore.toString(),
        riskCohort: assessment.cohort
      });

      res.json(assessment);
    } catch (error) {
      console.error("Error performing risk assessment:", error);
      res.status(500).json({ message: "Failed to perform risk assessment" });
    }
  });

  app.get("/api/risk-assessments/:shopId", authenticateToken, async (req, res) => {
    try {
      const { shopId } = req.params;
      
      // For shop owners, ensure they can only access their own assessments
      if (req.user?.role !== 'admin') {
        const userShops = await storage.getShopsByOwner(req.user!.userId);
        const hasAccess = userShops.some(shop => shop.id === shopId);
        
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      const assessments = await storage.getShopRiskAssessments(shopId);
      res.json(assessments);
    } catch (error) {
      console.error("Error fetching risk assessments:", error);
      res.status(500).json({ message: "Failed to fetch risk assessments" });
    }
  });

  // Enhanced loan eligibility with cohort-based assessment
  app.get("/api/shop/loan-eligibility", authenticateToken, async (req, res) => {
    try {
      const userShops = await storage.getShopsByOwner(req.user!.userId);
      const shop = userShops[0];
      
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      // Perform risk assessment
      const riskAssessment = await riskAssessmentEngine.assessShopRisk(shop.id);
      
      // Store assessment for loan application
      await storage.createRiskAssessment({
        shopId: shop.id,
        riskScore: riskAssessment.riskScore.toString(),
        cohortAssigned: riskAssessment.cohort,
        factors: riskAssessment.factors,
        salesLast14Days: riskAssessment.factors.salesPerformance?.toString() || '0',
        salesLast30Days: riskAssessment.factors.salesStability?.toString() || '0',
        salesStability: riskAssessment.factors.salesStability?.toString() || '0',
        assessmentType: 'loan_application',
        assessedBy: req.user?.userId
      });

      // Update shop with current risk data
      await storage.updateShop(shop.id, {
        riskScore: riskAssessment.riskScore.toString(),
        riskCohort: riskAssessment.cohort
      });

      const response = {
        isEligible: riskAssessment.maxLoanAmount > 0,
        maxAmount: riskAssessment.maxLoanAmount.toFixed(2),
        interestRate: (riskAssessment.interestRate * 100).toFixed(2), // Convert to percentage
        riskScore: riskAssessment.riskScore,
        cohort: riskAssessment.cohort,
        approvalProbability: riskAssessment.approvalProbability,
        reason: riskAssessment.reasoning.join(' '),
        salesHistory: {
          averageMonthlySales: (await storage.getShopSalesLast30Days(shop.id)).toFixed(2),
          salesConsistency: riskAssessment.factors.salesStability,
          growthTrend: riskAssessment.factors.salesPerformance
        },
        detailedFactors: riskAssessment.factors,
        reasoning: riskAssessment.reasoning
      };

      res.json(response);
    } catch (error) {
      console.error("Error checking loan eligibility:", error);
      res.status(500).json({ message: "Failed to check loan eligibility" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}