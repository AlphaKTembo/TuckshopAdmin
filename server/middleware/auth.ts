import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

interface JWTPayload {
  userId: string;
  username: string;
  role: 'admin' | 'shop_owner' | 'agent' | 'employee';
  // Present on employee tokens only: the single shop that employee may
  // act against. Owners resolve their shop through shops.ownerId.
  shopId?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: JWTPayload;
    }
  }
}

export const authenticateToken = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ message: 'Access token required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(403).json({ message: 'Invalid or expired token' });
  }
};

export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
};

export const requireShopOwnerOrAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'shop_owner')) {
    return res.status(403).json({ message: 'Shop owner or admin access required' });
  }
  next();
};

/**
 * Blocks employee (cashier) tokens. Use on anything an employee must
 * not reach: staff management, loans, reports, product deletion.
 * Employees are only ever meant to sell and refund.
 */
export const requireNotEmployee = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  if (req.user.role === 'employee') {
    return res.status(403).json({ message: 'Your account does not have access to this' });
  }
  next();
};
