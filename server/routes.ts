import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import {
  insertUserSchema, insertShopSchema, insertTransactionSchema,
  insertProductSchema, insertLoanSchema, insertExpenseSchema, loginSchema,
  insertCustomerSchema, insertRewardsTransactionSchema,
  requestCodeSchema, activateSchema,
  createEmployeeSchema, updateEmployeeSchema, employeePinLoginSchema,
  openShiftSchema, closeShiftSchema, createRefundSchema,
  type User as UserRow, type Shift as ShiftRow
} from "@shared/schema";
import {
  generateActivationCode, normalizeActivationCode, maskPhone, sendActivationSms
} from './services/activationCodes';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { z, ZodError } from 'zod';
import { pool } from './db';
import { authenticateToken, requireAdmin, requireNotEmployee } from './middleware/auth';
import type { ShiftTotals } from './storage';
import { loanEngine } from './services/loanEngine';
import { registerUploadRoutes } from './services/uploads';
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

/**
 * Employee rows go to the POS without their PIN hash or the unusable
 * password placeholder. hasPin lets the app show which staff still need
 * a PIN set without ever seeing the hash.
 */
function toEmployeeDto(user: UserRow) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    role: user.role,
    shopId: user.shopId,
    isActive: user.isActive,
    hasPin: Boolean(user.pinHash),
    createdAt: user.createdAt,
  };
}

/**
 * What should physically be in the drawer: the opening float, plus cash
 * taken, minus cash handed back. Card and mobile money never touch it.
 */
function expectedCashFor(shift: ShiftRow, totals: ShiftTotals): number {
  const float = parseFloat(shift.openingFloat || '0');
  return float + totals.cashSales - totals.cashRefunds;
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
  registerUploadRoutes(app);
  // ---- Public health endpoints (must be BEFORE auth-gated routes) ----
  app.get("/api/health", async (_req, res) => {
    const startedAt = Date.now();
    let db: "ok" | "error" = "ok";
    let dbLatencyMs = 0;
    let dbError: string | undefined;
    try {
      const t0 = Date.now();
      await pool.query("SELECT 1");
      dbLatencyMs = Date.now() - t0;
    } catch (e: any) {
      db = "error";
      dbError = e?.message || String(e);
    }
    const ok = db === "ok";
    res.status(ok ? 200 : 503).json({
      status: ok ? "ok" : "degraded",
      db,
      dbLatencyMs,
      dbError,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      tookMs: Date.now() - startedAt,
    });
  });

  // Mobile-client kill-switch / force-upgrade endpoint. Public + idempotent.
  app.get("/api/client/health", async (_req, res) => {
    // The mobile clients only block boot when forceUpgrade=true.
    // Tune these values via env vars without redeploying logic.
    const minVersion = process.env.MOBILE_MIN_VERSION || undefined;
    const forceUpgrade = process.env.MOBILE_FORCE_UPGRADE === "true";
    const message = process.env.MOBILE_UPGRADE_MESSAGE || undefined;
    const upgradeUrl = process.env.MOBILE_UPGRADE_URL || undefined;
    res.json({ forceUpgrade, minVersion, message, upgradeUrl });
  });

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
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Invalid request data", issues: error.flatten().fieldErrors });
      }
      console.error("[login] error:", error?.message || error);
      if (error?.code === "ECONNREFUSED" || error?.code === "57P03" || error?.code === "08006" || error?.code === "08001") {
        return res.status(503).json({ message: "Database unavailable. Please try again shortly." });
      }
      return res.status(500).json({ message: "Login failed. Please try again." });
    }
  });


  // ---- Phone + activation code auth (used by the mobile app) ----
  //
  // Step 1: user enters their phone number. We look it up; if it
  // matches a shop_owner with an activation code, we 'send' the code
  // by SMS (currently logged server-side; real provider wired later).
  // We always respond 200 with the same shape, regardless of whether
  // the phone exists, to prevent phone-number enumeration.
  app.post("/api/auth/request-code", async (req, res) => {
    try {
      const { phone } = requestCodeSchema.parse(req.body);
      const normalisedPhone = phone.replace(/[\s\-()]/g, '');

      const user = await storage.getUserByPhone(normalisedPhone);

      if (user && user.isActive && user.activationCode) {
        try {
          await sendActivationSms(normalisedPhone, user.activationCode);
        } catch (err) {
          console.error('[request-code] sms send failed:', err);
        }
      }

      return res.json({
        ok: true,
        message: 'If that number is registered, we just sent a code.',
        phoneMasked: maskPhone(normalisedPhone),
      });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: 'Invalid phone number', issues: error.flatten().fieldErrors });
      }
      console.error('[request-code] error:', error?.message || error);
      if (error?.code === 'ECONNREFUSED' || error?.code === '57P03' || error?.code === '08006' || error?.code === '08001') {
        return res.status(503).json({ message: 'Database unavailable. Please try again shortly.' });
      }
      return res.status(500).json({ message: 'Could not request code. Please try again.' });
    }
  });

  // Step 2: user enters phone + code. We validate both and, on match,
  // issue a JWT (same shape as /api/auth/login so the client can share
  // its post-auth path).
  app.post("/api/auth/activate", async (req, res) => {
    try {
      const { phone, code } = activateSchema.parse(req.body);
      const normalisedPhone = phone.replace(/[\s\-()]/g, '');
      const normalisedCode = normalizeActivationCode(code);
      if (!normalisedCode) {
        return res.status(400).json({ message: 'Invalid activation code' });
      }

      const user = await storage.getUserByPhone(normalisedPhone);
      if (!user || !user.isActive || !user.activationCode || user.activationCode !== normalisedCode) {
        return res.status(401).json({ message: 'Phone number and code do not match' });
      }

      const token = jwt.sign(
        { userId: user.id, username: user.username, role: user.role },
        JWT_SECRET,
        { expiresIn: '30d' }
      );

      return res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role,
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
        },
      });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: 'Invalid request data', issues: error.flatten().fieldErrors });
      }
      console.error('[activate] error:', error?.message || error);
      if (error?.code === 'ECONNREFUSED' || error?.code === '57P03' || error?.code === '08006' || error?.code === '08001') {
        return res.status(503).json({ message: 'Database unavailable. Please try again shortly.' });
      }
      return res.status(500).json({ message: 'Activation failed. Please try again.' });
    }
  });

  // ---- Admin: create a merchant by phone (mobile-app friendly) ----
  //
  // The agent endpoint already creates shop_owner + shop, but it
  // requires the caller to be role 'agent'. This admin route is the
  // same idea minus the agent restriction, optimised for the new
  // phone+activation-code flow: admin posts a phone number and a few
  // bits of shop info, server creates the user (auto-generating a
  // throwaway username/password the merchant never sees) and a shop,
  // returns the activation code so the admin can read/print/SMS it.
  app.post("/api/admin/merchants", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      const rawPhone = (body.phone || '').toString();
      const normalisedPhone = rawPhone.replace(/[\s\-()]/g, '');
      if (!/^\+?[0-9]{6,20}$/.test(normalisedPhone)) {
        return res.status(400).json({ message: 'A valid phone number is required' });
      }

      // Collision checks.
      const phoneClash = await storage.getUserByPhone(normalisedPhone);
      if (phoneClash) {
        return res.status(409).json({ message: 'A merchant with that phone already exists' });
      }

      // Auto-generate a throwaway username/email/password. These exist
      // only because the schema demands them; the merchant never sees
      // or uses them.
      const slug = Math.random().toString(36).substring(2, 10);
      const username = body.username ? String(body.username) : 'shop_' + slug;
      const email = body.email ? String(body.email) : 'shop_' + slug + '@kurasika.tech';
      const generatedPassword = Math.random().toString(36).substring(2, 12) + Math.random().toString(36).substring(2, 4).toUpperCase();
      const hashedPassword = await bcrypt.hash(generatedPassword, 10);

      let activationCode = '';
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generateActivationCode();
        const clash = await storage.getUserByActivationCode(candidate);
        if (!clash) { activationCode = candidate; break; }
      }
      if (!activationCode) {
        return res.status(500).json({ message: 'Could not allocate activation code; try again.' });
      }

      const user = await storage.createUser({
        username,
        email,
        password: hashedPassword,
        role: 'shop_owner',
        firstName: body.firstName || null,
        lastName: body.lastName || null,
        phone: normalisedPhone,
        activationCode,
      } as any);

      // Spin up a default shop so the merchant has somewhere to sell
      // from the moment they activate. Address/city/country are best
      // effort and can be edited from the app or admin later.
      const shop = await storage.createShop({
        ownerId: user.id,
        name: body.shopName || ((user.firstName || 'My') + "'s shop"),
        description: body.shopDescription || null,
        address: body.address || 'TBD',
        city: body.city || 'TBD',
        country: body.country || 'Zimbabwe',
        phone: normalisedPhone,
      } as any);

      return res.status(201).json({
        user: {
          id: user.id,
          phone: user.phone,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
        },
        shop: { id: shop.id, name: shop.name },
        activationCode,
      });
    } catch (error: any) {
      console.error('[admin/merchants] error:', error?.message || error);
      if (error instanceof ZodError) {
        return res.status(400).json({ message: 'Invalid request data', issues: error.flatten().fieldErrors });
      }
      return res.status(500).json({ message: 'Could not create merchant. Please try again.' });
    }
  });

  // Regenerate a merchant's activation code (e.g. lost phone, code
  // shared with the wrong person). Old code stops working immediately.
  app.post("/api/admin/merchants/:id/reset-activation-code", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const target = await storage.getUser(req.params.id);
      if (!target) return res.status(404).json({ message: 'Merchant not found' });

      let newCode = '';
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generateActivationCode();
        const clash = await storage.getUserByActivationCode(candidate);
        if (!clash || clash.id === target.id) { newCode = candidate; break; }
      }
      if (!newCode) {
        return res.status(500).json({ message: 'Could not allocate activation code; try again.' });
      }

      const updated = await storage.setUserActivationCode(target.id, newCode);
      return res.json({
        user: { id: updated.id, phone: updated.phone },
        activationCode: newCode,
      });
    } catch (error: any) {
      console.error('[admin/merchants/reset-code] error:', error?.message || error);
      return res.status(500).json({ message: 'Could not reset activation code.' });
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
        role: 'shop_owner' // Business owner registration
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

      // Hash the generated password (kept so the legacy web admin
      // panel can still log in as the merchant in a pinch; the
      // merchant themselves only ever uses phone + activation code).
      const hashedPassword = await bcrypt.hash(generatedPassword, 10);

      // Generate a persistent activation code for this merchant.
      // We retry on the (vanishingly rare) unique-constraint collision.
      let activationCode = '';
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generateActivationCode();
        const clash = await storage.getUserByActivationCode(candidate);
        if (!clash) { activationCode = candidate; break; }
      }
      if (!activationCode) {
        return res.status(500).json({ message: 'Could not allocate activation code; try again.' });
      }

      const user = await storage.createUser({
        ...validatedUserData,
        password: hashedPassword,
        activationCode,
      } as any);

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
        // The merchant uses phone + activationCode to sign in via
        // /api/auth/activate. We still return the auto-generated
        // username/password for legacy/admin tooling, but the
        // activation code is what should be SMSed/printed for the
        // merchant.
        generatedCredentials: {
          phone: user.phone,
          activationCode,
          username: user.username,
          password: generatedPassword,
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
      if (userRole === 'shop_owner') {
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
              const shopsWithCurrency = shops.map((shop: any) => {
        const market = marketForCountry(shop.country);
        return {
          ...shop,
          currency: market.currency,
          currencySymbol: market.currencySymbol,
        };
      });
      res.json({ shops: shopsWithCurrency, total: shopsWithCurrency.length });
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

      // An owner may edit how their shop presents itself and nothing
      // else. The permissive partial schema also covers commission,
      // credit limit, risk score and KYC status, which a shop must never
      // be able to set for itself.
      const OwnerEditableShop = z.object({
        name: z.string().min(1).max(120).optional(),
        description: z.string().max(500).nullish(),
        address: z.string().min(1).max(200).optional(),
        city: z.string().min(1).max(80).optional(),
        country: z.string().min(1).max(80).optional(),
        phone: z.string().max(30).nullish(),
      });

      const updates = req.user?.role === 'admin'
        ? insertShopSchema.partial().parse(req.body)
        : OwnerEditableShop.parse(req.body);
      const updatedShop = await storage.updateShop(req.params.id, updates as any);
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
        } else if (userRole === 'shop_owner') {
          const shop = await storage.getShop(shopId);
          hasAccess = shop && shop.ownerId === userId;
        } else if (userRole === 'employee') {
          hasAccess = req.user!.shopId === shopId;
        }

        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied" });
        }

        result = await storage.getShopTransactions(shopId, page, limit);
      } else {
        // No specific shopId provided - return user's accessible transactions
        if (userRole === 'admin') {
          result = await storage.getAllTransactions(page, limit);
        } else if (userRole === 'shop_owner') {
          // For business owners, get transactions from their shops
          const shops = await storage.getShopsByOwner(userId);
          if (shops.length === 0) {
            return res.status(404).json({ message: "No shop found" });
          }
          result = await storage.getShopTransactions(shops[0].id, page, limit);
        } else if (userRole === 'employee') {
          // Cashiers see their shop's sales, which is what the refund
          // flow needs to find the original sale.
          const employeeShopId = req.user!.shopId;
          if (!employeeShopId) {
            return res.status(404).json({ message: "No shop found for this account" });
          }
          result = await storage.getShopTransactions(employeeShopId, page, limit);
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

      // A cashier sells on their employer's shop, so ownership alone is
      // not enough: an employee is allowed in when the transaction is for
      // the shop they are attached to.
      const isOwner = shop.ownerId === req.user?.userId;
      const isShopEmployee = req.user?.role === 'employee' &&
        req.user?.shopId === transactionData.shopId;
      if (req.user?.role !== 'admin' && !isOwner && !isShopEmployee) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Attribution is taken from the token, never from the body, so a
      // sale cannot be pinned on someone else.
      transactionData.userId = req.user!.userId;

      // A shift id from an offline queue may name a till that never
      // reached the server. Dropping it beats failing the whole sale —
      // the money is what matters, the till link is bookkeeping.
      if (transactionData.shiftId) {
        const shift = await storage.getShift(transactionData.shiftId);
        if (!shift || shift.shopId !== transactionData.shopId) {
          transactionData.shiftId = null;
        }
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
      if (!['admin', 'shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
      // A cashier cannot sell what they cannot see, so employees read the
      // catalogue of the shop they are attached to. Writing is still
      // owner-only, enforced on the POST/PUT/DELETE routes below.
      if (!['shop_owner', 'employee'].includes(req.user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found" });
      }

      const products = await storage.getShopProducts(shopId);
      res.json(products);
    } catch (error) {
      console.error("Error fetching products:", error);
      res.status(500).json({ message: "Failed to fetch products" });
    }
  });

  app.post("/api/products", authenticateToken, async (req, res) => {
    try {
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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

      if (!['shop_owner', 'branch_manager', 'cashier'].includes(userRole)) {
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
      } else if (userRole === 'shop_owner') {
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

      if (!['shop_owner', 'branch_manager', 'cashier'].includes(userRole)) {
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
      } else if (userRole === 'shop_owner') {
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

      if (!['shop_owner', 'branch_manager', 'cashier'].includes(userRole)) {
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
      } else if (userRole === 'shop_owner') {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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

      if (!['shop_owner', 'shop_owner'].includes(userRole)) {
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

      if (!['shop_owner', 'shop_owner'].includes(userRole)) {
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
      } else if (userRole === 'shop_owner') {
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
      } else if (userRole === 'shop_owner') {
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
      } else if (userRole === 'shop_owner') {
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
      } else if (userRole === 'shop_owner') {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
          // Check if transaction has product data in metadata
          if (t.metadata && t.metadata.items && Array.isArray(t.metadata.items)) {
            t.metadata.items.forEach(item => {
              if (item.productId) {
                if (!productSales[item.productId]) {
                  productSales[item.productId] = { sales: 0, quantity: 0 };
                }
                productSales[item.productId].sales += Number(item.unitPrice) * Number(item.quantity);
                productSales[item.productId].quantity += Number(item.quantity);
              }
            });
          }
          // Fallback: check for direct productId field
          else if (t.productId) {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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

  // ---- Merchant-facing loan application ----
  //
  // A shop owner submits an application from inside the mobile app.
  // We:
  //   1) verify they own a shop,
  //   2) refuse if amount/term look bogus,
  //   3) compute an interest rate from the risk engine,
  //   4) persist a 'pending' loan that an admin will later approve.
  //
  // We deliberately do NOT auto-approve here. Admins still need to
  // review and call PUT /api/loans/:id/approve via the web panel.
  app.post("/api/shop/loans/apply", authenticateToken, async (req, res) => {
    try {
      if (req.user?.role !== 'shop_owner') {
        return res.status(403).json({ message: 'Only shop owners can apply for loans' });
      }

      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: 'No shop found for this user' });
      }
      const shop = shops[0];

      // Parse + validate the merchant-supplied fields. We keep this
      // schema tight: amount/term/purpose/notes only. Anything else
      // (interest rate, total amount, status, risk score) is server-
      // computed so a malicious client can't talk us into a 0% loan.
      const ApplySchema = z.object({
        amount: z.coerce.number().positive().max(100000),
        termDays: z.coerce.number().int().min(7).max(365),
        purpose: z.string().min(1).max(120).optional(),
        notes: z.string().max(2000).optional(),
      });
      const input = ApplySchema.parse(req.body);

      // One pending/active loan at a time per shop. Prevents a shop
      // from spamming applications while one is still under review.
      const existing = await storage.getShopLoans(shop.id);
      const blockingStatuses = new Set(['pending', 'approved', 'disbursed', 'repaying']);
      const hasOpen = existing.some(l => blockingStatuses.has(l.status as string));
      if (hasOpen) {
        return res.status(409).json({
          message: 'You already have an open loan or application. Please wait until it is resolved before applying again.',
        });
      }

      const riskAssessment = await loanEngine.assessRisk(shop.id);
      const interestRate = loanEngine.calculateInterestRate(riskAssessment.score);
      const totalAmount = loanEngine.calculateTotalAmount(input.amount, interestRate, input.termDays);

      const loan = await storage.createLoan({
        shopId: shop.id,
        amount: input.amount.toString(),
        requestedAmount: input.amount.toString(),
        termDays: input.termDays,
        interestRate: interestRate.toString(),
        totalAmount: totalAmount.toString(),
        riskScore: riskAssessment.score.toString(),
        status: 'pending',
        purpose: input.purpose,
        notes: input.notes,
      } as any);

      return res.status(201).json(loan);
    } catch (error: any) {
      if (error?.name === 'ZodError') {
        return res.status(400).json({
          message: 'Invalid loan application',
          issues: error.flatten?.().fieldErrors,
        });
      }
      console.error('[loan-apply] error:', error?.message || error);
      return res.status(500).json({ message: 'Could not submit loan application. Please try again.' });
    }
  });

  app.get("/api/shop/loans/:id/repayments", authenticateToken, async (req, res) => {
    try {
      if (req.user?.role !== 'shop_owner') {
        return res.status(403).json({ message: "Access denied" });
      }
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: 'No shop found for this user' });
      }
      const loan = await storage.getLoan(req.params.id);
      if (!loan || loan.shopId !== shops[0].id) {
        return res.status(404).json({ message: 'Loan not found' });
      }
      const repayments = await storage.getLoanRepayments(loan.id);
      res.json({ repayments, total: repayments.length });
    } catch (error: any) {
      console.error('[loan-repayments] error:', error?.message || error);
      res.status(500).json({ message: 'Failed to load repayments' });
    }
  });

  // Paying a loan back by hand, as opposed to the automatic deduction
  // from sales. Used both for a top-up payment and for settling a loan
  // early, which is the same operation with the full outstanding amount.
  app.post("/api/shop/loans/:id/repay", authenticateToken, async (req, res) => {
    try {
      if (req.user?.role !== 'shop_owner') {
        return res.status(403).json({ message: 'Only shop owners can repay loans' });
      }

      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: 'No shop found for this user' });
      }
      const shop = shops[0];

      const loan = await storage.getLoan(req.params.id);
      if (!loan || loan.shopId !== shop.id) {
        return res.status(404).json({ message: 'Loan not found' });
      }
      if (!['disbursed', 'repaying'].includes(loan.status as string)) {
        return res.status(409).json({
          message: 'Only a disbursed loan can be repaid.',
        });
      }

      const RepaySchema = z.object({
        amount: z.coerce.number().positive().max(1_000_000),
        reference: z.string().max(120).optional(),
      });
      const input = RepaySchema.parse(req.body);

      const totalAmount = parseFloat(loan.totalAmount || '0');
      const alreadyRepaid = parseFloat(loan.repaidAmount || '0');
      const outstanding = Math.max(totalAmount - alreadyRepaid, 0);
      if (outstanding <= 0) {
        return res.status(409).json({ message: 'This loan is already settled.' });
      }
      // Overpaying is capped rather than rejected: a merchant paying "the
      // rest of it" in cash should not be blocked by a rounding cent.
      const amount = Math.min(input.amount, outstanding);

      const repayment = await storage.createLoanRepayment({
        loanId: loan.id,
        amount: amount.toFixed(2),
        method: 'manual_payment',
        reference: input.reference || `MAN-${Date.now()}`,
      } as any);

      const newRepaid = alreadyRepaid + amount;
      const settled = newRepaid >= totalAmount - 0.005;
      const updated = await storage.updateLoan(loan.id, {
        repaidAmount: newRepaid.toFixed(2),
        status: settled ? 'completed' : 'repaying',
      } as any);

      return res.status(201).json({
        loan: updated,
        repayment,
        outstanding: Math.max(totalAmount - newRepaid, 0).toFixed(2),
        settled,
      });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          message: 'Invalid repayment',
          issues: error.flatten().fieldErrors,
        });
      }
      console.error('[loan-repay] error:', error?.message || error);
      return res.status(500).json({ message: 'Could not record the repayment. Please try again.' });
    }
  });

  app.get("/api/shop/loans", authenticateToken, async (req, res) => {
    try {
      if (!['shop_owner', 'shop_owner'].includes(req.user?.role || '')) {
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

  // Market configuration endpoints — multi-country / multi-currency.
  // Zimbabwe exposes both USD and ZWL so merchants can pick either.
  const SHA_SHA_MARKETS = [
    { id: 'zw-usd', country: 'Zimbabwe', currency: 'USD', currencySymbol: '$', isActive: true, taxRate: '0.15', mobileMoneyProviders: ['EcoCash', 'OneMoney'], timeZone: 'Africa/Harare' },
    { id: 'zw-zwl', country: 'Zimbabwe', currency: 'ZWL', currencySymbol: 'ZWL$', isActive: true, taxRate: '0.15', mobileMoneyProviders: ['EcoCash', 'OneMoney'], timeZone: 'Africa/Harare' },
    { id: 'za-zar', country: 'South Africa', currency: 'ZAR', currencySymbol: 'R', isActive: true, taxRate: '0.15', mobileMoneyProviders: ['SnapScan', 'Zapper'], timeZone: 'Africa/Johannesburg' },
    { id: 'ke-kes', country: 'Kenya', currency: 'KES', currencySymbol: 'KSh', isActive: true, taxRate: '0.16', mobileMoneyProviders: ['M-Pesa', 'Airtel Money'], timeZone: 'Africa/Nairobi' },
    { id: 'zm-zmw', country: 'Zambia', currency: 'ZMW', currencySymbol: 'K', isActive: true, taxRate: '0.16', mobileMoneyProviders: ['Airtel Money', 'MTN MoMo'], timeZone: 'Africa/Lusaka' },
    { id: 'bw-bwp', country: 'Botswana', currency: 'BWP', currencySymbol: 'P', isActive: true, taxRate: '0.14', mobileMoneyProviders: ['Orange Money'], timeZone: 'Africa/Gaborone' },
    { id: 'na-nad', country: 'Namibia', currency: 'NAD', currencySymbol: 'N$', isActive: true, taxRate: '0.15', mobileMoneyProviders: [], timeZone: 'Africa/Windhoek' },
    { id: 'mz-mzn', country: 'Mozambique', currency: 'MZN', currencySymbol: 'MT', isActive: true, taxRate: '0.17', mobileMoneyProviders: ['M-Pesa', 'e-Mola'], timeZone: 'Africa/Maputo' },
    { id: 'mw-mwk', country: 'Malawi', currency: 'MWK', currencySymbol: 'MK', isActive: true, taxRate: '0.165', mobileMoneyProviders: ['Airtel Money', 'TNM Mpamba'], timeZone: 'Africa/Blantyre' },
    { id: 'tz-tzs', country: 'Tanzania', currency: 'TZS', currencySymbol: 'TSh', isActive: true, taxRate: '0.18', mobileMoneyProviders: ['M-Pesa', 'Tigo Pesa'], timeZone: 'Africa/Dar_es_Salaam' },
    { id: 'ug-ugx', country: 'Uganda', currency: 'UGX', currencySymbol: 'USh', isActive: true, taxRate: '0.18', mobileMoneyProviders: ['MTN MoMo', 'Airtel Money'], timeZone: 'Africa/Kampala' },
    { id: 'ng-ngn', country: 'Nigeria', currency: 'NGN', currencySymbol: '₦', isActive: true, taxRate: '0.075', mobileMoneyProviders: ['Opay', 'PalmPay'], timeZone: 'Africa/Lagos' },
    { id: 'gh-ghs', country: 'Ghana', currency: 'GHS', currencySymbol: 'GH₵', isActive: true, taxRate: '0.125', mobileMoneyProviders: ['MTN MoMo', 'Vodafone Cash'], timeZone: 'Africa/Accra' },
    { id: 'rw-rwf', country: 'Rwanda', currency: 'RWF', currencySymbol: 'FRw', isActive: true, taxRate: '0.18', mobileMoneyProviders: ['MTN MoMo', 'Airtel Money'], timeZone: 'Africa/Kigali' },
    { id: 'us-usd', country: 'United States', currency: 'USD', currencySymbol: '$', isActive: true, taxRate: '0.00', mobileMoneyProviders: [], timeZone: 'America/New_York' },
  ];

  function marketForCountry(country: string) {
    const c = String(country || '').toLowerCase();
    return SHA_SHA_MARKETS.find(m => m.country.toLowerCase() === c) || SHA_SHA_MARKETS[0];
  }

  app.get("/api/markets", authenticateToken, async (req, res) => {
    try {
      res.json(SHA_SHA_MARKETS);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch markets" });
    }
  });

  app.get("/api/markets/active", async (req, res) => {
    try {
      res.json(SHA_SHA_MARKETS.filter(m => m.isActive));
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch active markets" });
    }
  });

  // Catalog sync endpoints for offline support
  // ---- Shared product catalog (CSV-seeded) ----
  //
  // Merchants search this list and add items to their shop inventory.
  // Admins / agents seed it by uploading a CSV (image_url column holds
  // HTTPS photo links — CSV cannot embed binary images).

  app.get("/api/catalog/search", authenticateToken, async (req, res) => {
    try {
      const q = String(req.query.q || "");
      const category = req.query.category ? String(req.query.category) : undefined;
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 40;
      const items = await storage.searchCatalogProducts(q, { category, limit });
      res.json({ items, total: items.length, query: q });
    } catch (error) {
      console.error("[catalog/search]", error);
      res.status(500).json({ message: "Failed to search catalog" });
    }
  });

  app.post("/api/catalog/:id/add-to-shop", authenticateToken, async (req, res) => {
    try {
      if (req.user?.role !== "shop_owner") {
        return res.status(403).json({ message: "Only shop owners can add catalog items" });
      }
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }
      const shop = shops[0];
      const catalogItem = await storage.getCatalogProduct(req.params.id);
      if (!catalogItem || !catalogItem.isActive) {
        return res.status(404).json({ message: "Catalog product not found" });
      }

      // Don't duplicate by barcode within the shop.
      if (catalogItem.barcode) {
        const existing = await storage.getShopProducts(shop.id);
        const dup = existing.find(
          (p) => p.barcode && p.barcode === catalogItem.barcode && p.isActive,
        );
        if (dup) {
          return res.status(409).json({
            message: "You already have this product in your shop",
            product: dup,
          });
        }
      }

      const stockQuantity =
        typeof req.body?.stockQuantity === "number"
          ? Math.max(0, Math.floor(req.body.stockQuantity))
          : 0;
      const sellingPrice =
        req.body?.sellingPrice != null
          ? String(req.body.sellingPrice)
          : catalogItem.sellingPrice;
      const costPrice =
        req.body?.costPrice != null
          ? String(req.body.costPrice)
          : catalogItem.costPrice ?? undefined;

      const product = await storage.createProduct({
        shopId: shop.id,
        name: catalogItem.name,
        description: catalogItem.description,
        barcode: catalogItem.barcode,
        category: catalogItem.category,
        costPrice: costPrice ?? null,
        sellingPrice,
        stockQuantity,
        lowStockThreshold: 10,
        packs: (catalogItem.packs as any) ?? [],
        imageUrl: catalogItem.imageUrl,
        isActive: true,
      } as any);

      res.status(201).json(product);
    } catch (error: any) {
      console.error("[catalog/add-to-shop]", error?.message || error);
      res.status(500).json({ message: "Could not add product to shop" });
    }
  });

  app.get("/api/admin/catalog/template.csv", authenticateToken, async (req, res) => {
    try {
      if (!["admin", "agent"].includes(req.user?.role || "")) {
        return res.status(403).json({ message: "Admin or agent access required" });
      }
      const { catalogTemplateCsv } = await import("./services/catalogCsv");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="shasha-catalog-template.csv"',
      );
      res.send(catalogTemplateCsv());
    } catch (error) {
      res.status(500).json({ message: "Failed to generate template" });
    }
  });

  app.post("/api/admin/catalog/import-csv", authenticateToken, async (req, res) => {
    try {
      if (!["admin", "agent"].includes(req.user?.role || "")) {
        return res.status(403).json({ message: "Admin or agent access required" });
      }
      const { catalogRowsFromCsv } = await import("./services/catalogCsv");
      const csvText =
        typeof req.body === "string"
          ? req.body
          : typeof req.body?.csv === "string"
            ? req.body.csv
            : "";
      if (!csvText.trim()) {
        return res.status(400).json({
          message: 'Send CSV as raw text/csv body or JSON { "csv": "..." }',
        });
      }
      const { rows, errors } = catalogRowsFromCsv(csvText);
      if (rows.length === 0) {
        return res.status(400).json({
          message: "No valid product rows found in CSV",
          errors,
        });
      }
      const payload = rows.map((r) => ({
        name: r.name,
        description: r.description,
        barcode: r.barcode,
        category: r.category,
        costPrice: r.costPrice,
        sellingPrice: r.sellingPrice,
        imageUrl: r.imageUrl,
        packs: r.packs ?? [],
        isActive: true,
      }));
      const result = await storage.bulkCreateCatalogProducts(payload as any);
      res.status(201).json({
        ok: true,
        imported: rows.length,
        created: result.created,
        updated: result.updated,
        parseErrors: errors,
      });
    } catch (error: any) {
      console.error("[catalog/import-csv]", error?.message || error);
      res.status(500).json({ message: "CSV import failed" });
    }
  });

  // Merchant: bulk-import products into *their* shop from a CSV
  // (same columns as the catalog template). Useful when a merchant
  // already has their own stock list.
  app.post("/api/shop/products/import-csv", authenticateToken, async (req, res) => {
    try {
      if (req.user?.role !== "shop_owner") {
        return res.status(403).json({ message: "Only shop owners can import products" });
      }
      const shops = await storage.getShopsByOwner(req.user.userId);
      if (shops.length === 0) {
        return res.status(404).json({ message: "No shop found" });
      }
      const shop = shops[0];
      const { catalogRowsFromCsv } = await import("./services/catalogCsv");
      const csvText =
        typeof req.body === "string"
          ? req.body
          : typeof req.body?.csv === "string"
            ? req.body.csv
            : "";
      if (!csvText.trim()) {
        return res.status(400).json({
          message: 'Send CSV as raw text/csv body or JSON { "csv": "..." }',
        });
      }
      const { rows, errors } = catalogRowsFromCsv(csvText);
      if (rows.length === 0) {
        return res.status(400).json({ message: "No valid rows", errors });
      }

      let created = 0;
      const createdProducts = [];
      for (const r of rows) {
        const product = await storage.createProduct({
          shopId: shop.id,
          name: r.name,
          description: r.description,
          barcode: r.barcode,
          category: r.category,
          costPrice: r.costPrice ?? null,
          sellingPrice: r.sellingPrice,
          stockQuantity: 0,
          lowStockThreshold: 10,
          packs: r.packs ?? [],
          imageUrl: r.imageUrl,
          isActive: true,
        } as any);
        createdProducts.push(product);
        created++;
      }
      res.status(201).json({
        ok: true,
        created,
        products: createdProducts,
        parseErrors: errors,
      });
    } catch (error: any) {
      console.error("[shop/products/import-csv]", error?.message || error);
      res.status(500).json({ message: "Shop CSV import failed" });
    }
  });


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
      if (req.user?.role === 'shop_owner') {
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
      if (req.user?.role === 'shop_owner') {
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
      if (req.user?.role === 'shop_owner') {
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
      if (req.user?.role === 'shop_owner') {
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
      if (req.user?.role === 'shop_owner') {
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

  // Get shops qualified for loan review (admin only)
  app.get("/api/admin/loan-qualifications", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const qualifiedShops = await loanEngine.getShopsQualifiedForLoanReview();
      res.json({ qualifiedShops, total: qualifiedShops.length });
    } catch (error) {
      console.error('Error fetching loan qualifications:', error);
      res.status(500).json({ message: "Failed to fetch loan qualifications" });
    }
  });

  // Update minimum trading weeks setting (admin only)
  app.put("/api/admin/settings/minimum-trading-weeks", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { weeks } = req.body;
      if (!weeks || weeks < 1 || weeks > 52) {
        return res.status(400).json({ message: "Invalid weeks value. Must be between 1 and 52." });
      }

      await storage.updateSystemSetting('minimum_trading_weeks', weeks.toString());
      res.json({ message: "Minimum trading weeks updated successfully", weeks });
    } catch (error) {
      console.error('Error updating minimum trading weeks:', error);
      res.status(500).json({ message: "Failed to update setting" });
    }
  });

  // Get current minimum trading weeks setting
  app.get("/api/admin/settings/minimum-trading-weeks", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const setting = await storage.getSystemSetting('minimum_trading_weeks');
      const weeks = setting ? parseInt(setting.value) : 4;
      res.json({ weeks });
    } catch (error) {
      console.error('Error fetching minimum trading weeks:', error);
      res.status(500).json({ message: "Failed to fetch setting" });
    }
  });

  // Get all system settings
  app.get("/api/settings", authenticateToken, requireAdmin, async (req, res) => {
    try {
      // Fetch real settings from database with fallback defaults
      const [
        defaultCommissionRate,
        maxLoanAmount,
        minLoanAmount,
        defaultInterestRate,
        maxLoanTerm,
        minLoanTerm,
        autoApprovalThreshold,
        enableNotifications,
        enableSmsAlerts,
        backupFrequency,
        maintenanceMode,
        systemName,
        supportEmail,
        supportPhone,
        companyAddress
      ] = await Promise.all([
        storage.getSystemSetting('default_commission_rate'),
        storage.getSystemSetting('max_loan_amount'),
        storage.getSystemSetting('min_loan_amount'),
        storage.getSystemSetting('default_interest_rate'),
        storage.getSystemSetting('max_loan_term'),
        storage.getSystemSetting('min_loan_term'),
        storage.getSystemSetting('auto_approval_threshold'),
        storage.getSystemSetting('enable_notifications'),
        storage.getSystemSetting('enable_sms_alerts'),
        storage.getSystemSetting('backup_frequency'),
        storage.getSystemSetting('maintenance_mode'),
        storage.getSystemSetting('system_name'),
        storage.getSystemSetting('support_email'),
        storage.getSystemSetting('support_phone'),
        storage.getSystemSetting('company_address')
      ]);

      const settings = {
        id: "1",
        defaultCommissionRate: defaultCommissionRate?.value || "2.50",
        maxLoanAmount: maxLoanAmount?.value || "5000.00",
        minLoanAmount: minLoanAmount?.value || "50.00", 
        defaultInterestRate: defaultInterestRate?.value || "10.00",
        maxLoanTerm: parseInt(maxLoanTerm?.value || "90"),
        minLoanTerm: parseInt(minLoanTerm?.value || "7"),
        autoApprovalThreshold: autoApprovalThreshold?.value || "500.00",
        enableNotifications: enableNotifications?.value === "true" || true,
        enableSmsAlerts: enableSmsAlerts?.value === "true" || true,
        backupFrequency: backupFrequency?.value || "daily",
        maintenanceMode: maintenanceMode?.value === "true" || false,
        systemName: systemName?.value || "TuckShop Finance",
        supportEmail: supportEmail?.value || "support@tuckshop.com",
        supportPhone: supportPhone?.value || "+263123456789",
        companyAddress: companyAddress?.value || "123 Finance Street, Harare, Zimbabwe",
      };
      
      res.json(settings);
    } catch (error) {
      console.error('Error fetching system settings:', error);
      res.status(500).json({ message: "Failed to fetch settings" });
    }
  });

  // Update system settings
  app.put("/api/settings", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const {
        defaultCommissionRate,
        maxLoanAmount,
        minLoanAmount,
        defaultInterestRate,
        maxLoanTerm,
        minLoanTerm,
        autoApprovalThreshold,
        enableNotifications,
        enableSmsAlerts,
        maintenanceMode,
        systemName,
        supportEmail,
        supportPhone,
        companyAddress
      } = req.body;

      // Store individual settings
      if (defaultCommissionRate) await storage.updateSystemSetting('default_commission_rate', defaultCommissionRate);
      if (maxLoanAmount) await storage.updateSystemSetting('max_loan_amount', maxLoanAmount);
      if (minLoanAmount) await storage.updateSystemSetting('min_loan_amount', minLoanAmount);
      if (defaultInterestRate) await storage.updateSystemSetting('default_interest_rate', defaultInterestRate);
      if (maxLoanTerm) await storage.updateSystemSetting('max_loan_term', maxLoanTerm.toString());
      if (minLoanTerm) await storage.updateSystemSetting('min_loan_term', minLoanTerm.toString());
      if (autoApprovalThreshold) await storage.updateSystemSetting('auto_approval_threshold', autoApprovalThreshold);
      if (typeof enableNotifications === 'boolean') await storage.updateSystemSetting('enable_notifications', enableNotifications.toString());
      if (typeof enableSmsAlerts === 'boolean') await storage.updateSystemSetting('enable_sms_alerts', enableSmsAlerts.toString());
      if (typeof maintenanceMode === 'boolean') await storage.updateSystemSetting('maintenance_mode', maintenanceMode.toString());
      if (systemName) await storage.updateSystemSetting('system_name', systemName);
      if (supportEmail) await storage.updateSystemSetting('support_email', supportEmail);
      if (supportPhone) await storage.updateSystemSetting('support_phone', supportPhone);
      if (companyAddress) await storage.updateSystemSetting('company_address', companyAddress);

      res.json({ message: "Settings updated successfully" });
    } catch (error) {
      console.error('Error updating system settings:', error);
      res.status(500).json({ message: "Failed to update settings" });
    }
  });

  // Analytics endpoints for admin dashboard
  app.get("/api/analytics/transaction-types", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const transactionData = await storage.getAllTransactions();
      const transactions = transactionData.transactions || [];
      const typeStats = transactions.reduce((acc: any, transaction: any) => {
        const type = transaction.type || 'sale';
        acc[type] = (acc[type] || 0) + 1;
        return acc;
      }, {});

      const total = Object.values(typeStats).reduce((sum: number, count: any) => sum + count, 0);
      const result = Object.entries(typeStats).map(([name, count]: [string, any]) => ({
        name: name.charAt(0).toUpperCase() + name.slice(1),
        value: total > 0 ? Math.round((count / total) * 100) : 0,
        count
      }));

      res.json(result);
    } catch (error) {
      console.error('Error fetching transaction types:', error);
      res.status(500).json({ message: "Failed to fetch transaction types" });
    }
  });

  app.get("/api/analytics/payment-methods", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const transactionData = await storage.getAllTransactions();
      const transactions = transactionData.transactions || [];
      const paymentStats = transactions.reduce((acc: any, transaction: any) => {
        const method = transaction.paymentMethod || 'cash';
        acc[method] = (acc[method] || 0) + 1;
        return acc;
      }, {});

      const total = Object.values(paymentStats).reduce((sum: number, count: any) => sum + count, 0);
      const result = Object.entries(paymentStats).map(([name, count]: [string, any]) => ({
        name: name.charAt(0).toUpperCase() + name.slice(1).replace('_', ' '),
        value: total > 0 ? Math.round((count / total) * 100) : 0,
        count
      }));

      res.json(result);
    } catch (error) {
      console.error('Error fetching payment methods:', error);
      res.status(500).json({ message: "Failed to fetch payment methods" });
    }
  });

  app.get("/api/analytics/loan-status", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const loans = await storage.getAllLoans();
      const statusStats = loans.loans.reduce((acc: any, loan: any) => {
        const status = loan.status;
        if (!acc[status]) {
          acc[status] = { count: 0, amount: 0 };
        }
        acc[status].count += 1;
        acc[status].amount += parseFloat(loan.amount);
        return acc;
      }, {});

      const result = Object.entries(statusStats).map(([status, data]: [string, any]) => ({
        status: status.charAt(0).toUpperCase() + status.slice(1),
        count: data.count,
        amount: Math.round(data.amount)
      }));

      res.json(result);
    } catch (error) {
      console.error('Error fetching loan status:', error);
      res.status(500).json({ message: "Failed to fetch loan status" });
    }
  });

  app.get("/api/analytics/growth-rate", authenticateToken, requireAdmin, async (req, res) => {
    try {
      // Get all transactions and calculate growth based on recent vs previous period
      const transactionData = await storage.getAllTransactions();
      const transactions = transactionData.transactions || [];
      
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000));
      const sixtyDaysAgo = new Date(now.getTime() - (60 * 24 * 60 * 60 * 1000));

      const recentTransactions = transactions.filter((t: any) => {
        const transactionDate = new Date(t.createdAt);
        return transactionDate >= thirtyDaysAgo && transactionDate <= now;
      });

      const previousTransactions = transactions.filter((t: any) => {
        const transactionDate = new Date(t.createdAt);
        return transactionDate >= sixtyDaysAgo && transactionDate < thirtyDaysAgo;
      });

      const recentRevenue = recentTransactions.reduce((sum: number, t: any) => sum + parseFloat(t.amount || '0'), 0);
      const previousRevenue = previousTransactions.reduce((sum: number, t: any) => sum + parseFloat(t.amount || '0'), 0);

      const growthRate = previousRevenue > 0 
        ? ((recentRevenue - previousRevenue) / previousRevenue) * 100 
        : recentRevenue > 0 ? 100 : 0;

      res.json({ growthRate: Math.round(growthRate * 10) / 10 });
    } catch (error) {
      console.error('Error calculating growth rate:', error);
      res.json({ growthRate: 0 });
    }
  });

  // Airtime/Data statistics endpoint
  app.get("/api/airtime/stats", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const transactionData = await storage.getAllTransactions();
      const transactions = transactionData.transactions || [];
      
      const airtimeTransactions = transactions.filter((t: any) => t.type === 'airtime');
      const dataTransactions = transactions.filter((t: any) => t.type === 'data');
      
      const totalAirtimeSales = airtimeTransactions.reduce((sum: number, t: any) => sum + parseFloat(t.amount || '0'), 0);
      const totalDataSales = dataTransactions.reduce((sum: number, t: any) => sum + parseFloat(t.amount || '0'), 0);
      const totalCommission = (airtimeTransactions.length + dataTransactions.length) * 0.05; // Assume 5% commission
      
      // Find most common operator (if available in metadata)
      const operators: any = {};
      [...airtimeTransactions, ...dataTransactions].forEach((t: any) => {
        const operator = t.metadata?.operator || 'Unknown';
        operators[operator] = (operators[operator] || 0) + 1;
      });
      const topOperator = Object.keys(operators).reduce((a, b) => operators[a] > operators[b] ? a : b, 'EcoCash');

      res.json({
        totalAirtimeSales: totalAirtimeSales.toFixed(2),
        totalDataSales: totalDataSales.toFixed(2),
        totalCommission: totalCommission.toFixed(2),
        transactionCount: airtimeTransactions.length + dataTransactions.length,
        topOperator
      });
    } catch (error) {
      console.error('Error fetching airtime stats:', error);
      res.status(500).json({ message: "Failed to fetch airtime stats" });
    }
  });

  // User statistics endpoint
  app.get("/api/users/stats", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const users = await storage.getAllUsers();
      const usersArray = users.users || [];
      
      const totalUsers = usersArray.length;
      const activeUsers = usersArray.filter((u: any) => u.isActive !== false).length;
      const adminUsers = usersArray.filter((u: any) => u.role === 'admin').length;
      const shopOwners = usersArray.filter((u: any) => ['shop_owner', 'shop_owner'].includes(u.role)).length;

      res.json({
        totalUsers,
        activeUsers,
        adminUsers,
        shopOwners
      });
    } catch (error) {
      console.error('Error fetching user stats:', error);
      res.status(500).json({ message: "Failed to fetch user stats" });
    }
  });

  // Test endpoint for sales calculation
  app.get("/api/shop/test-sales", authenticateToken, async (req, res) => {
    try {
      const userShops = await storage.getShopsByOwner(req.user!.userId);
      const shop = userShops[0];
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }
      
      console.log(`[DEBUG] Testing sales for shop ${shop.id}`);
      const sales14Days = await storage.getShopSalesLast14Days(shop.id);
      console.log(`[DEBUG] Sales result: ${sales14Days}`);
      
      res.json({ shopId: shop.id, sales14Days });
    } catch (error) {
      console.error("Error testing sales:", error);
      res.status(500).json({ message: "Failed to test sales" });
    }
  });

  // Enhanced loan eligibility with cohort-based assessment
  app.get("/api/shop/loan-eligibility", authenticateToken, async (req, res) => {
    try {
      console.log('[DEBUG] Loan eligibility endpoint called');
      const userShops = await storage.getShopsByOwner(req.user!.userId);
      const shop = userShops[0];
      console.log('[DEBUG] Shop found:', shop?.id);
      
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      // Get correct 14-day sales data FIRST
      console.log(`[DEBUG] Getting 14-day sales for shop ${shop.id}`);
      const directSales = await storage.getShopSalesLast14Days(shop.id);
      console.log(`[DEBUG] Storage function returned:`, directSales);

      // Perform risk assessment
      const riskAssessment = await riskAssessmentEngine.assessShopRisk(shop.id);
      console.log(`[DEBUG] Risk assessment completed`);
      
      // Store assessment for loan application
      await storage.createRiskAssessment({
        shopId: shop.id,
        riskScore: riskAssessment.riskScore.toString(),
        cohortAssigned: riskAssessment.cohort,
        factors: riskAssessment.factors,
        salesLast14Days: directSales.toString(),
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
          averageMonthlySales: directSales.toFixed(2),
          salesConsistency: riskAssessment.factors.salesStability,
          growthTrend: riskAssessment.factors.salesPerformance
        },
        detailedFactors: riskAssessment.factors,
        reasoning: riskAssessment.reasoning
      };

      console.log(`[DEBUG] Final response averageMonthlySales:`, response.salesHistory.averageMonthlySales);

      res.json(response);
    } catch (error) {
      console.error("Error checking loan eligibility:", error);
      res.status(500).json({ message: "Failed to check loan eligibility" });
    }
  });

  // Customer Rewards API endpoints
  
  // Get or create customer by phone number
  app.post('/api/customers/lookup', authenticateToken, async (req, res) => {
    try {
      const { phone, firstName, lastName } = req.body;
      
      if (!phone) {
        return res.status(400).json({ message: "Phone number is required" });
      }

      let customer = await storage.getCustomerByPhone(phone);
      
      if (!customer) {
        // Create new customer
        const customerData = {
          phone,
          firstName: firstName || null,
          lastName: lastName || null,
          totalPoints: 0,
          totalSpent: '0.00'
        };
        
        customer = await storage.createCustomer(customerData);
      }

      res.json({ 
        success: true, 
        data: customer 
      });
    } catch (error) {
      console.error("Error looking up customer:", error);
      res.status(500).json({ message: "Failed to lookup customer" });
    }
  });

  // Add points for a purchase (called when processing transaction)
  app.post('/api/customers/:customerId/points', authenticateToken, async (req, res) => {
    try {
      const { customerId } = req.params;
      const { shopId, transactionId, purchaseAmount } = req.body;

      if (!shopId || !purchaseAmount) {
        return res.status(400).json({ message: "Shop ID and purchase amount are required" });
      }

      // Calculate points: 1 point for every $10 spent
      const pointsEarned = Math.floor(parseFloat(purchaseAmount) / 10);

      if (pointsEarned > 0) {
        // Create rewards transaction
        const rewardsTransaction = await storage.createRewardsTransaction({
          customerId,
          shopId,
          transactionId: transactionId || null,
          pointsEarned,
          pointsRedeemed: 0,
          purchaseAmount,
          description: `Earned ${pointsEarned} points from $${purchaseAmount} purchase`
        });

        // Update customer total points and spent
        await storage.updateCustomerPoints(customerId, pointsEarned, parseFloat(purchaseAmount));

        res.json({
          success: true,
          data: {
            pointsEarned,
            rewardsTransaction
          }
        });
      } else {
        res.json({
          success: true,
          data: {
            pointsEarned: 0,
            message: "Purchase amount too small to earn points"
          }
        });
      }
    } catch (error) {
      console.error("Error adding points:", error);
      res.status(500).json({ message: "Failed to add points" });
    }
  });

  // Get customer points balance and history
  app.get('/api/customers/:customerId/rewards', authenticateToken, async (req, res) => {
    try {
      const { customerId } = req.params;
      
      const customer = await storage.getCustomer(customerId);
      if (!customer) {
        return res.status(404).json({ message: "Customer not found" });
      }

      const rewardsHistory = await storage.getCustomerRewardsHistory(customerId);

      res.json({
        success: true,
        data: {
          customer: {
            id: customer.id,
            phone: customer.phone,
            firstName: customer.firstName,
            lastName: customer.lastName,
            totalPoints: customer.totalPoints,
            totalSpent: customer.totalSpent
          },
          rewardsHistory
        }
      });
    } catch (error) {
      console.error("Error getting customer rewards:", error);
      res.status(500).json({ message: "Failed to get customer rewards" });
    }
  });

  // Redeem points (for future use)
  app.post('/api/customers/:customerId/redeem', authenticateToken, async (req, res) => {
    try {
      const { customerId } = req.params;
      const { shopId, pointsToRedeem, description } = req.body;

      if (!shopId || !pointsToRedeem || pointsToRedeem <= 0) {
        return res.status(400).json({ message: "Shop ID and valid points amount are required" });
      }

      const customer = await storage.getCustomer(customerId);
      if (!customer) {
        return res.status(404).json({ message: "Customer not found" });
      }

      if (customer.totalPoints < pointsToRedeem) {
        return res.status(400).json({ message: "Insufficient points balance" });
      }

      // Create redemption transaction
      const rewardsTransaction = await storage.createRewardsTransaction({
        customerId,
        shopId,
        pointsEarned: 0,
        pointsRedeemed: pointsToRedeem,
        description: description || `Redeemed ${pointsToRedeem} points`
      });

      // Update customer points (subtract redeemed points)
      await storage.updateCustomerPoints(customerId, -pointsToRedeem, 0);

      res.json({
        success: true,
        data: {
          pointsRedeemed: pointsToRedeem,
          remainingPoints: customer.totalPoints - pointsToRedeem,
          rewardsTransaction
        }
      });
    } catch (error) {
      console.error("Error redeeming points:", error);
      res.status(500).json({ message: "Failed to redeem points" });
    }
  });

  // ==========================================================
  // Employees, till shifts and refunds (POS app)
  // ==========================================================
  //
  // Roles in play here:
  //   shop_owner — creates employees, sees every shift and refund
  //   employee   — sells, refunds, opens/closes their own shift only
  //
  // Employees authenticate with a till PIN rather than the phone +
  // activation-code flow, because the POS device is shared: a cashier
  // taking over the till picks their name and types four digits.

  /**
   * The shop the caller is allowed to act on. Owners get their first
   * shop; employees get the shop stamped on their token, which they
   * cannot change. Returns null when the caller has no shop at all.
   */
  async function resolveShopId(req: any): Promise<string | null> {
    if (!req.user) return null;
    if (req.user.role === 'employee') {
      return req.user.shopId || null;
    }
    const owned = await storage.getShopsByOwner(req.user.userId);
    return owned.length > 0 ? owned[0].id : null;
  }

  // A 4-digit PIN is only 10k combinations, so throttle per employee.
  // In-memory is adequate: the POS talks to one process, and a restart
  // clearing the counters is not a meaningful attack window.
  const PIN_MAX_ATTEMPTS = 5;
  const PIN_LOCKOUT_MS = 5 * 60 * 1000;
  const pinAttempts = new Map<string, { count: number; firstAt: number }>();

  function pinLockoutRemainingMs(employeeId: string): number {
    const record = pinAttempts.get(employeeId);
    if (!record) return 0;
    const elapsed = Date.now() - record.firstAt;
    if (elapsed > PIN_LOCKOUT_MS) {
      pinAttempts.delete(employeeId);
      return 0;
    }
    return record.count >= PIN_MAX_ATTEMPTS ? PIN_LOCKOUT_MS - elapsed : 0;
  }

  function recordFailedPin(employeeId: string) {
    const record = pinAttempts.get(employeeId);
    if (!record || Date.now() - record.firstAt > PIN_LOCKOUT_MS) {
      pinAttempts.set(employeeId, { count: 1, firstAt: Date.now() });
      return;
    }
    record.count += 1;
  }

  // ---- Employee management (owner only) ----

  app.get("/api/shop/employees", authenticateToken, requireNotEmployee, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }
      const includeInactive = req.query.includeInactive === 'true';
      const employees = await storage.getShopEmployees(shopId, includeInactive);
      res.json({
        employees: employees.map(toEmployeeDto),
      });
    } catch (error: any) {
      console.error('[employees:list] error:', error?.message || error);
      res.status(500).json({ message: "Failed to load employees" });
    }
  });

  app.post("/api/shop/employees", authenticateToken, requireNotEmployee, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }

      const input = createEmployeeSchema.parse(req.body);
      const shop = await storage.getShop(shopId);
      if (!shop) {
        return res.status(404).json({ message: "Shop not found" });
      }

      // Employees never log in by username, but the column is NOT NULL
      // and unique, so derive a stable readable one.
      const base = `${input.firstName}${input.lastName || ''}`
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '') || 'cashier';
      let username = `${base}_${Math.random().toString(36).slice(2, 7)}`;
      while (await storage.getUserByUsername(username)) {
        username = `${base}_${Math.random().toString(36).slice(2, 7)}`;
      }

      if (input.phone) {
        const normalisedPhone = input.phone.replace(/[\s\-()]/g, '');
        const existing = await storage.getUserByPhone(normalisedPhone);
        if (existing) {
          return res.status(409).json({ message: "That phone number is already in use" });
        }
      }

      const pinHash = await bcrypt.hash(input.pin, 10);
      // The password column is NOT NULL but employees have no password;
      // store an unusable random hash so nothing can authenticate with it.
      const unusablePassword = await bcrypt.hash(
        `no-password-${Math.random().toString(36)}${Date.now()}`, 10,
      );

      const employee = await storage.createUser({
        username,
        email: null,
        password: unusablePassword,
        role: 'employee',
        firstName: input.firstName,
        lastName: input.lastName || null,
        phone: input.phone ? input.phone.replace(/[\s\-()]/g, '') : null,
        shopId,
        pinHash,
        isActive: true,
      } as any);

      res.status(201).json({ employee: toEmployeeDto(employee) });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Invalid employee details", issues: error.flatten().fieldErrors });
      }
      console.error('[employees:create] error:', error?.message || error);
      res.status(500).json({ message: "Failed to create employee" });
    }
  });

  app.put("/api/shop/employees/:id", authenticateToken, requireNotEmployee, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }

      const target = await storage.getUser(req.params.id);
      if (!target || target.role !== 'employee' || target.shopId !== shopId) {
        return res.status(404).json({ message: "Employee not found" });
      }

      const input = updateEmployeeSchema.parse(req.body);
      const updates: Record<string, unknown> = {};
      if (input.firstName !== undefined) updates.firstName = input.firstName;
      if (input.lastName !== undefined) updates.lastName = input.lastName;
      if (input.isActive !== undefined) updates.isActive = input.isActive;
      if (input.phone !== undefined) {
        updates.phone = input.phone.replace(/[\s\-()]/g, '');
      }
      if (input.pin !== undefined) {
        updates.pinHash = await bcrypt.hash(input.pin, 10);
        // A changed PIN clears any active lockout.
        pinAttempts.delete(target.id);
      }

      const updated = await storage.updateUser(target.id, updates as any);
      res.json({ employee: toEmployeeDto(updated) });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Invalid employee details", issues: error.flatten().fieldErrors });
      }
      console.error('[employees:update] error:', error?.message || error);
      res.status(500).json({ message: "Failed to update employee" });
    }
  });

  // Deactivate rather than delete: their past sales must keep pointing
  // at a real user row for attribution and cash-up history.
  app.delete("/api/shop/employees/:id", authenticateToken, requireNotEmployee, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }
      const target = await storage.getUser(req.params.id);
      if (!target || target.role !== 'employee' || target.shopId !== shopId) {
        return res.status(404).json({ message: "Employee not found" });
      }

      const openShift = await storage.getOpenShiftForUser(shopId, target.id);
      if (openShift) {
        return res.status(409).json({
          message: "This employee still has an open shift. Close their till first.",
          shiftId: openShift.id,
        });
      }

      await storage.updateUser(target.id, { isActive: false } as any);
      res.json({ ok: true });
    } catch (error: any) {
      console.error('[employees:deactivate] error:', error?.message || error);
      res.status(500).json({ message: "Failed to deactivate employee" });
    }
  });

  // ---- Employee PIN login ----

  app.post("/api/auth/employee-login", async (req, res) => {
    try {
      const { shopId, employeeId, pin } = employeePinLoginSchema.parse(req.body);

      const lockedFor = pinLockoutRemainingMs(employeeId);
      if (lockedFor > 0) {
        return res.status(429).json({
          message: "Too many incorrect PIN attempts. Try again shortly.",
          retryAfterSeconds: Math.ceil(lockedFor / 1000),
        });
      }

      const employee = await storage.getUser(employeeId);
      const valid = employee
        && employee.role === 'employee'
        && employee.isActive
        && employee.shopId === shopId
        && employee.pinHash
        && await bcrypt.compare(pin, employee.pinHash);

      if (!valid || !employee) {
        recordFailedPin(employeeId);
        return res.status(401).json({ message: "Incorrect PIN" });
      }

      pinAttempts.delete(employeeId);

      const token = jwt.sign(
        {
          userId: employee.id,
          username: employee.username,
          role: employee.role,
          shopId: employee.shopId,
        },
        JWT_SECRET,
        { expiresIn: '30d' },
      );

      const openShift = await storage.getOpenShiftForUser(shopId, employee.id);
      // The shop name heads the receipts a cashier prints, and they never
      // call /api/shops, so it is handed over at sign-in.
      const shop = await storage.getShop(shopId);

      res.json({
        token,
        shop: shop ? { id: shop.id, name: shop.name } : null,
        user: {
          id: employee.id,
          username: employee.username,
          email: employee.email,
          role: employee.role,
          firstName: employee.firstName,
          lastName: employee.lastName,
          phone: employee.phone,
          shopId: employee.shopId,
        },
        openShift: openShift || null,
      });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Invalid login details", issues: error.flatten().fieldErrors });
      }
      console.error('[employee-login] error:', error?.message || error);
      res.status(500).json({ message: "Sign in failed. Please try again." });
    }
  });

  // ---- Shifts (till sessions) ----

  app.get("/api/shop/shifts/current", authenticateToken, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }
      const shift = await storage.getOpenShiftForUser(shopId, req.user!.userId);
      if (!shift) {
        return res.json({ shift: null });
      }
      const totals = await storage.getShiftTotals(shift.id);
      res.json({ shift, totals, expectedCash: expectedCashFor(shift, totals) });
    } catch (error: any) {
      console.error('[shifts:current] error:', error?.message || error);
      res.status(500).json({ message: "Failed to load current shift" });
    }
  });

  app.post("/api/shop/shifts/open", authenticateToken, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }
      const input = openShiftSchema.parse(req.body);

      // Opening twice is almost always a double-tap or a replayed
      // offline queue item, so return the existing shift instead of
      // creating a second one.
      const existing = await storage.getOpenShiftForUser(shopId, req.user!.userId);
      if (existing) {
        return res.status(200).json({ shift: existing, alreadyOpen: true });
      }

      const shift = await storage.createShift({
        ...(input.id ? { id: input.id } : {}),
        shopId,
        userId: req.user!.userId,
        status: 'open',
        openingFloat: input.openingFloat.toFixed(2),
        openedAt: input.openedAt ? new Date(input.openedAt) : new Date(),
        notes: input.notes || null,
      } as any);

      res.status(201).json({ shift });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Invalid shift details", issues: error.flatten().fieldErrors });
      }
      console.error('[shifts:open] error:', error?.message || error);
      res.status(500).json({ message: "Failed to open shift" });
    }
  });

  app.post("/api/shop/shifts/:id/close", authenticateToken, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }

      const shift = await storage.getShift(req.params.id);
      if (!shift || shift.shopId !== shopId) {
        return res.status(404).json({ message: "Shift not found" });
      }
      // A cashier may only close their own till; an owner may close any
      // till in their shop, for the cashier who walked off with it open.
      if (req.user!.role === 'employee' && shift.userId !== req.user!.userId) {
        return res.status(403).json({ message: "That till belongs to someone else" });
      }
      if (shift.status === 'closed') {
        return res.status(200).json({ shift, alreadyClosed: true });
      }

      const input = closeShiftSchema.parse(req.body);
      const totals = await storage.getShiftTotals(shift.id);
      const expectedCash = expectedCashFor(shift, totals);
      const variance = input.countedCash - expectedCash;

      const closed = await storage.updateShift(shift.id, {
        status: 'closed',
        closedAt: input.closedAt ? new Date(input.closedAt) : new Date(),
        countedCash: input.countedCash.toFixed(2),
        expectedCash: expectedCash.toFixed(2),
        variance: variance.toFixed(2),
        cashSales: totals.cashSales.toFixed(2),
        cardSales: totals.cardSales.toFixed(2),
        mobileMoneySales: totals.mobileMoneySales.toFixed(2),
        creditSales: totals.creditSales.toFixed(2),
        cashRefunds: totals.cashRefunds.toFixed(2),
        salesCount: totals.salesCount,
        refundCount: totals.refundCount,
        notes: input.notes ?? shift.notes,
        closedByUserId: req.user!.userId,
      } as any);

      res.json({ shift: closed, totals, expectedCash, variance });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Invalid cash-up details", issues: error.flatten().fieldErrors });
      }
      console.error('[shifts:close] error:', error?.message || error);
      res.status(500).json({ message: "Failed to close shift" });
    }
  });

  // Shift history is a management view, so employees are kept out.
  app.get("/api/shop/shifts", authenticateToken, requireNotEmployee, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }
      const page = parseInt(req.query.page as string) || 1;
      const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
      const result = await storage.getShopShifts(shopId, page, limit);
      res.json(result);
    } catch (error: any) {
      console.error('[shifts:list] error:', error?.message || error);
      res.status(500).json({ message: "Failed to load shifts" });
    }
  });

  // ---- Customers and loyalty points ----
  //
  // A customer belongs to the platform, not to one shop: the same phone
  // number walking into a second tuckshop should find their points.
  // Cashiers need these, so employees are allowed.

  app.get("/api/shop/customers/lookup", authenticateToken, async (req, res) => {
    try {
      const phone = (req.query.phone as string || '').trim();
      if (phone.length < 6) {
        return res.status(400).json({ message: "Enter a full phone number" });
      }
      const customer = await storage.getCustomerByPhone(phone);
      if (!customer) {
        return res.json({ customer: null });
      }
      const rewards = await storage.getCustomerRewardsTransactions(customer.id);
      res.json({ customer, rewards });
    } catch (error: any) {
      console.error('[customers:lookup] error:', error?.message || error);
      res.status(500).json({ message: "Failed to look up customer" });
    }
  });

  app.post("/api/shop/customers", authenticateToken, async (req, res) => {
    try {
      const CustomerInput = z.object({
        phone: z.string().min(6).max(30),
        firstName: z.string().max(80).optional(),
        lastName: z.string().max(80).optional(),
        email: z.string().email().max(160).optional(),
      });
      const input = CustomerInput.parse(req.body);

      // Signing up someone who already exists is the normal case at a
      // till, so this returns the existing record instead of failing on
      // the unique phone.
      const existing = await storage.getCustomerByPhone(input.phone);
      if (existing) {
        return res.status(200).json({ customer: existing, alreadyExisted: true });
      }

      const customer = await storage.createCustomer({
        phone: input.phone,
        firstName: input.firstName || null,
        lastName: input.lastName || null,
        email: input.email || null,
      } as any);
      res.status(201).json({ customer });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Invalid customer details", issues: error.flatten().fieldErrors });
      }
      console.error('[customers:create] error:', error?.message || error);
      res.status(500).json({ message: "Failed to save customer" });
    }
  });

  app.post("/api/shop/customers/:id/points", authenticateToken, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }

      const PointsInput = z.object({
        // Client-generated so a retried offline award is not paid twice.
        id: z.string().min(1).optional(),
        purchaseAmount: z.coerce.number().min(0).max(1_000_000),
        points: z.coerce.number().int().min(0).max(1_000_000),
        transactionId: z.string().optional(),
        description: z.string().max(200).optional(),
      });
      const input = PointsInput.parse(req.body);

      const customer = await storage.getCustomer(req.params.id);
      if (!customer) {
        return res.status(404).json({ message: "Customer not found" });
      }

      // A till that lost signal will retry the award it already queued.
      // Recognising the id it generated is what stops the customer being
      // credited twice for one purchase.
      if (input.id) {
        const already = await storage.getRewardsTransaction(input.id);
        if (already) {
          return res.status(200).json({ customer, reward: already, duplicate: true });
        }
      }

      const reward = await storage.createRewardsTransaction({
        ...(input.id ? { id: input.id } : {}),
        customerId: customer.id,
        shopId,
        // A sale that has not synced yet must not break the award, so an
        // unknown transaction id is simply not linked.
        transactionId: input.transactionId && await storage.getTransaction(input.transactionId)
          ? input.transactionId
          : null,
        pointsEarned: input.points,
        purchaseAmount: input.purchaseAmount.toFixed(2),
        description: input.description || 'Points earned from purchase',
      } as any);

      const updated = await storage.updateCustomerPoints(
        customer.id,
        input.points,
        input.purchaseAmount,
      );

      res.status(201).json({ customer: updated, reward });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Invalid points award", issues: error.flatten().fieldErrors });
      }
      console.error('[customers:points] error:', error?.message || error);
      res.status(500).json({ message: "Failed to award points" });
    }
  });

  // ---- Refunds ----

  app.post("/api/shop/refunds", authenticateToken, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }

      const input = createRefundSchema.parse(req.body);

      // Replayed offline queue items must not refund twice.
      if (input.id) {
        const existing = await storage.getRefund(input.id);
        if (existing) {
          return res.status(200).json({ refund: existing, duplicate: true });
        }
      }

      const original = await storage.getTransaction(input.transactionId);
      if (!original || original.shopId !== shopId) {
        return res.status(404).json({ message: "Original sale not found" });
      }
      if (original.type !== 'sale') {
        return res.status(400).json({ message: "Only sales can be refunded" });
      }
      if (original.status === 'refunded') {
        return res.status(409).json({ message: "This sale has already been fully refunded" });
      }

      const saleTotal = parseFloat(original.amount);
      const alreadyRefunded = parseFloat(original.refundedAmount || '0');
      const refundableRemaining = saleTotal - alreadyRefunded;

      const saleItemRows = await storage.getTransactionSaleItems(original.id);

      // No items supplied means refund whatever is left in full.
      const isPartial = Array.isArray(input.items) && input.items.length > 0;
      let amount: number;
      let items: any[];

      if (isPartial) {
        items = input.items!.map((item) => ({
          saleItemId: item.saleItemId || null,
          productId: item.productId || null,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice).toFixed(2),
          totalPrice: (Number(item.unitPrice) * item.quantity).toFixed(2),
        }));
        amount = items.reduce((sum, item) => sum + parseFloat(item.totalPrice), 0);
      } else {
        items = saleItemRows.map((row) => ({
          saleItemId: row.id,
          productId: row.productId,
          productName: row.productName,
          quantity: row.quantity,
          unitPrice: row.unitPrice,
          totalPrice: row.totalPrice,
        }));
        amount = refundableRemaining;
      }

      if (amount <= 0) {
        return res.status(400).json({ message: "Refund amount must be more than zero" });
      }
      // Rounding tolerance so a full refund of a decimal total is not
      // rejected by a fraction of a cent.
      if (amount > refundableRemaining + 0.005) {
        return res.status(400).json({
          message: `Refund exceeds what is left on this sale`,
          refundableRemaining: refundableRemaining.toFixed(2),
        });
      }

      const openShift = await storage.getOpenShiftForUser(shopId, req.user!.userId);

      // Same reasoning as on sales: a till id that never made it to the
      // server must not sink the refund. Fall back to the open till.
      let shiftId: string | null = openShift?.id || null;
      if (input.shiftId) {
        const named = await storage.getShift(input.shiftId);
        if (named && named.shopId === shopId) {
          shiftId = named.id;
        }
      }

      const refund = await storage.createRefund({
        ...(input.id ? { id: input.id } : {}),
        shopId,
        transactionId: original.id,
        userId: req.user!.userId,
        shiftId,
        type: isPartial ? 'partial' : 'full',
        amount: amount.toFixed(2),
        paymentMethod: input.paymentMethod || original.paymentMethod,
        reason: input.reason,
        reference: `RFD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        restocked: input.restocked !== false,
        ...(input.createdAt ? { createdAt: new Date(input.createdAt) } : {}),
      } as any, items);

      const refundItemRows = await storage.getRefundItems(refund.id);
      res.status(201).json({ refund, items: refundItemRows });
    } catch (error: any) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: "Invalid refund details", issues: error.flatten().fieldErrors });
      }
      console.error('[refunds:create] error:', error?.message || error);
      res.status(500).json({ message: "Failed to process refund" });
    }
  });

  app.get("/api/shop/refunds", authenticateToken, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }
      const page = parseInt(req.query.page as string) || 1;
      const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
      const result = await storage.getShopRefunds(shopId, page, limit);
      res.json(result);
    } catch (error: any) {
      console.error('[refunds:list] error:', error?.message || error);
      res.status(500).json({ message: "Failed to load refunds" });
    }
  });

  app.get("/api/transactions/:id/refunds", authenticateToken, async (req, res) => {
    try {
      const shopId = await resolveShopId(req);
      if (!shopId) {
        return res.status(404).json({ message: "No shop found for this account" });
      }
      const original = await storage.getTransaction(req.params.id);
      if (!original || original.shopId !== shopId) {
        return res.status(404).json({ message: "Sale not found" });
      }
      const refundRows = await storage.getTransactionRefunds(original.id);
      const withItems = await Promise.all(
        refundRows.map(async (refund) => ({
          ...refund,
          items: await storage.getRefundItems(refund.id),
        })),
      );
      res.json({ refunds: withItems });
    } catch (error: any) {
      console.error('[refunds:for-transaction] error:', error?.message || error);
      res.status(500).json({ message: "Failed to load refunds" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}