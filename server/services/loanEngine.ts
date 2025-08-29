import { storage } from '../storage';

interface RiskAssessment {
  score: number;
  factors: {
    salesHistory: number;
    transactionVolume: number;
    repaymentHistory: number;
    businessAge: number;
    diversification: number;
  };
  recommendation: 'approve' | 'reject' | 'manual_review';
}

class LoanEngine {
  async assessRisk(shopId: string): Promise<RiskAssessment> {
    const shop = await storage.getShop(shopId);
    if (!shop) {
      throw new Error('Shop not found');
    }

    // Get shop transaction history (last 6 months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const { transactions } = await storage.getShopTransactions(shopId, 1, 1000);
    const recentTransactions = transactions.filter(t =>
      new Date(t.createdAt) >= sixMonthsAgo && t.status === 'completed'
    );

    // Get loan history
    const loans = await storage.getShopLoans(shopId);

    // Calculate factors
    const factors = {
      salesHistory: this.calculateSalesHistoryScore(recentTransactions),
      transactionVolume: this.calculateTransactionVolumeScore(recentTransactions),
      repaymentHistory: this.calculateRepaymentHistoryScore(loans),
      businessAge: this.calculateBusinessAgeScore(shop.createdAt),
      diversification: this.calculateDiversificationScore(recentTransactions)
    };

    // Calculate overall score (weighted average)
    const weights = {
      salesHistory: 0.3,
      transactionVolume: 0.25,
      repaymentHistory: 0.3,
      businessAge: 0.1,
      diversification: 0.05
    };

    const score = Object.keys(factors).reduce((total, key) => {
      return total + (factors[key as keyof typeof factors] * weights[key as keyof typeof weights]);
    }, 0);

    let recommendation: 'approve' | 'reject' | 'manual_review';
    if (score >= 75) {
      recommendation = 'approve';
    } else if (score >= 50) {
      recommendation = 'manual_review';
    } else {
      recommendation = 'reject';
    }

    return {
      score: Math.round(score),
      factors,
      recommendation
    };
  }

  async assessLoanEligibility(shopId: string) {
    try {
      const riskAssessment = await this.assessRisk(shopId);
      const shop = await storage.getShop(shopId);
      if (!shop) {
        throw new Error('Shop not found');
      }

      // Get transaction data for sales analysis (last 2 weeks)
      const { transactions } = await storage.getShopTransactions(shopId, 1, 1000);
      const completedTransactions = transactions.filter(t => t.status === 'completed');

      // Calculate last 2 weeks sales
      const twoWeeksAgo = new Date();
      twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);

      const last2WeeksTransactions = completedTransactions.filter(t => {
        const date = new Date(t.createdAt);
        return date >= twoWeeksAgo;
      });

      const last2WeeksSales = last2WeeksTransactions.reduce((sum, t) => sum + Number(t.amount), 0);

      // Determine eligibility - lower threshold for tuckshops
      const isEligible = riskAssessment.score >= 50 && last2WeeksSales >= 50; // Minimum $50 in last 2 weeks

      // Calculate max loan amount (75% of last 2 weeks sales)
      const maxAmount = Math.min(last2WeeksSales * 0.75, 5000); // Max 75% of 2-week sales or $5k

      // Interest rate based on risk score
      const interestRate = Math.max(5, Math.min(25, 30 - (riskAssessment.score / 4)));

      return {
        isEligible,
        maxAmount: maxAmount.toString(),
        interestRate: Math.round(interestRate * 100) / 100,
        riskScore: riskAssessment.score,
        reason: isEligible
          ? `Based on your last 2 weeks sales of $${last2WeeksSales.toFixed(2)} and ${riskAssessment.score}/100 risk score, you qualify for up to 75% of your recent sales as a loan.`
          : riskAssessment.score < 50
            ? `Your current risk score of ${riskAssessment.score}/100 needs improvement. Focus on consistent sales and payment history.`
            : last2WeeksSales < 50
              ? `You need at least $50 in sales over the last 2 weeks to qualify. Current 2-week sales: $${last2WeeksSales.toFixed(2)}`
              : 'Build your sales history to qualify for loans.',
        salesHistory: {
          averageMonthlySales: last2WeeksSales.toString(), // Using 2-week sales for display
          salesConsistency: 0, // Simplified for 2-week period
          growthTrend: 0 // Simplified for 2-week period
        }
      };
    } catch (error) {
      console.error('Loan eligibility assessment error:', error);
      // Return a default response if assessment fails
      return {
        isEligible: false,
        maxAmount: "0",
        interestRate: 0,
        riskScore: 0,
        reason: "Unable to assess loan eligibility at this time. Please ensure you have sufficient sales history.",
        salesHistory: {
          averageMonthlySales: "0",
          salesConsistency: 0,
          growthTrend: 0
        }
      };
    }
  }

  private calculateSalesHistoryScore(transactions: any[]): number {
    if (transactions.length === 0) return 0;

    const totalSales = transactions.reduce((sum, t) => sum + Number(t.amount), 0);
    const avgMonthlySales = totalSales / 6; // 6 months

    // Score based on average monthly sales
    if (avgMonthlySales >= 50000) return 100; // $500+
    if (avgMonthlySales >= 20000) return 80;  // $200+
    if (avgMonthlySales >= 10000) return 60;  // $100+
    if (avgMonthlySales >= 5000) return 40;   // $50+
    if (avgMonthlySales >= 1000) return 20;   // $10+
    return 10;
  }

  private calculateTransactionVolumeScore(transactions: any[]): number {
    if (transactions.length === 0) return 0;

    const avgMonthlyTransactions = transactions.length / 6;

    // Score based on transaction frequency
    if (avgMonthlyTransactions >= 200) return 100;
    if (avgMonthlyTransactions >= 100) return 80;
    if (avgMonthlyTransactions >= 50) return 60;
    if (avgMonthlyTransactions >= 20) return 40;
    if (avgMonthlyTransactions >= 10) return 20;
    return 10;
  }

  private calculateRepaymentHistoryScore(loans: any[]): number {
    if (loans.length === 0) return 70; // Neutral score for new businesses

    const completedLoans = loans.filter(l => l.status === 'completed');
    const defaultedLoans = loans.filter(l => l.status === 'defaulted');

    if (defaultedLoans.length > 0) {
      const defaultRate = defaultedLoans.length / loans.length;
      if (defaultRate >= 0.3) return 0;   // 30%+ default rate
      if (defaultRate >= 0.2) return 20;  // 20%+ default rate
      if (defaultRate >= 0.1) return 40;  // 10%+ default rate
    }

    if (completedLoans.length === 0) return 70; // No completed loans yet

    // Score based on successful completion rate
    const completionRate = completedLoans.length / loans.length;
    if (completionRate >= 0.95) return 100;
    if (completionRate >= 0.85) return 80;
    if (completionRate >= 0.70) return 60;
    return 40;
  }

  private calculateBusinessAgeScore(createdAt: Date): number {
    const now = new Date();
    const ageInMonths = (now.getTime() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24 * 30);

    if (ageInMonths >= 24) return 100; // 2+ years
    if (ageInMonths >= 12) return 80;  // 1+ year
    if (ageInMonths >= 6) return 60;   // 6+ months
    if (ageInMonths >= 3) return 40;   // 3+ months
    return 20;
  }

  private calculateDiversificationScore(transactions: any[]): number {
    if (transactions.length === 0) return 0;

    const typeCount = new Set(transactions.map(t => t.type)).size;
    const paymentMethodCount = new Set(transactions.map(t => t.paymentMethod)).size;

    // Score based on transaction type and payment method diversity
    const diversityScore = (typeCount * 25) + (paymentMethodCount * 15);
    return Math.min(diversityScore, 100);
  }

  calculateInterestRate(riskScore: number): number {
    // Base rate + risk premium
    const baseRate = 0.15; // 15% annual base rate

    if (riskScore >= 80) return baseRate; // Lowest risk
    if (riskScore >= 70) return baseRate + 0.05; // 20%
    if (riskScore >= 60) return baseRate + 0.10; // 25%
    if (riskScore >= 50) return baseRate + 0.15; // 30%
    return baseRate + 0.25; // 40% for highest risk
  }

  calculateTotalAmount(principal: number, annualRate: number, termDays: number): number {
    // Simple interest calculation
    const interest = principal * annualRate * (termDays / 365);
    return principal + interest;
  }

  calculateMaxLoanAmount(shopId: string, riskScore: number, avgMonthlySales: number): number {
    // Base loan amount on monthly sales and risk score
    const baseAmount = avgMonthlySales * 0.5; // 50% of monthly sales
    const riskMultiplier = riskScore / 100;

    return Math.min(baseAmount * riskMultiplier, 100000); // Max $1000
  }

  async processAutomaticRepayment(shopId: string): Promise<void> {
    // Get active loans for the shop
    const loans = await storage.getShopLoans(shopId);
    const activeLoans = loans.filter(l => l.status === 'repaying');

    // Get today's transactions for the shop
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const { transactions } = await storage.getShopTransactions(shopId, 1, 100);
    const todayTransactions = transactions.filter(t => {
      const txDate = new Date(t.createdAt);
      txDate.setHours(0, 0, 0, 0);
      return txDate.getTime() === today.getTime() && t.status === 'completed';
    });

    const todayRevenue = todayTransactions.reduce((sum, t) => sum + Number(t.amount), 0);

    // Calculate repayment percentage (e.g., 10% of daily revenue)
    const repaymentPercentage = 0.10;
    const availableForRepayment = todayRevenue * repaymentPercentage;

    if (availableForRepayment <= 0) return;

    // Process repayments for active loans (oldest first)
    let remainingAmount = availableForRepayment;

    for (const loan of activeLoans.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())) {
      if (remainingAmount <= 0) break;

      const outstandingAmount = Number(loan.totalAmount) - Number(loan.repaidAmount);
      const repaymentAmount = Math.min(remainingAmount, outstandingAmount);

      if (repaymentAmount > 0) {
        // Create repayment record
        await storage.createLoanRepayment({
          loanId: loan.id,
          amount: repaymentAmount.toString(),
          method: 'auto_deduction',
          reference: `AUTO-${Date.now()}`
        });

        // Update loan
        const newRepaidAmount = Number(loan.repaidAmount) + repaymentAmount;
        const newStatus = newRepaidAmount >= Number(loan.totalAmount) ? 'completed' : 'repaying';

        await storage.updateLoan(loan.id, {
          repaidAmount: newRepaidAmount.toString(),
          status: newStatus as any
        });

        remainingAmount -= repaymentAmount;
      }
    }
  }
}

export const loanEngine = new LoanEngine();