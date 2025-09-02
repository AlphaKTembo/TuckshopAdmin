import { storage } from "../storage";
import type { Shop, CohortPolicy } from "@shared/schema";

export interface RiskFactors {
  salesLast14Days: number;
  salesLast30Days: number;
  salesStability: number;
  businessTenure: number;
  repaymentHistory: {
    totalLoans: number;
    repaidOnTime: number;
    averageRepaymentDays: number;
  };
  kycLevel: 'basic' | 'intermediate' | 'advanced';
  shopStatus: string;
}

export interface RiskAssessmentResult {
  riskScore: number; // 0-100 scale
  cohort: 'A' | 'B' | 'C' | 'D';
  maxLoanAmount: number;
  interestRate: number;
  approvalProbability: number;
  factors: {
    salesPerformance: number;
    salesStability: number;
    repaymentHistory: number;
    businessTenure: number;
    kycLevel: number;
    liquidityRisk: number;
  };
  reasoning: string[];
}

export class RiskAssessmentEngine {
  
  /**
   * Calculate comprehensive risk score for a shop
   */
  async assessShopRisk(shopId: string): Promise<RiskAssessmentResult> {
    const shop = await storage.getShop(shopId);
    if (!shop) {
      throw new Error('Shop not found');
    }

    // Gather risk factors
    const factors = await this.gatherRiskFactors(shopId, shop);
    
    // Calculate individual factor scores
    const factorScores = this.calculateFactorScores(factors);
    
    // Calculate overall risk score (weighted average)
    const riskScore = this.calculateOverallRiskScore(factorScores);
    
    // Assign cohort based on risk score
    const cohort = this.assignCohort(riskScore);
    
    // Get cohort policy
    const cohortPolicy = await storage.getCohortPolicy(cohort);
    if (!cohortPolicy) {
      throw new Error(`Cohort policy not found for cohort ${cohort}`);
    }
    
    // Calculate loan terms
    const maxLoanAmount = this.calculateMaxLoanAmount(factors, cohortPolicy);
    const interestRate = this.calculateInterestRate(riskScore, cohortPolicy);
    const approvalProbability = this.calculateApprovalProbability(riskScore, cohortPolicy);
    
    // Generate reasoning
    const reasoning = this.generateReasoning(factorScores, factors, cohort);

    return {
      riskScore,
      cohort,
      maxLoanAmount,
      interestRate,
      approvalProbability,
      factors: factorScores,
      reasoning
    };
  }

  /**
   * Gather all risk factors for a shop
   */
  private async gatherRiskFactors(shopId: string, shop: Shop): Promise<RiskFactors> {
    const [
      salesLast14Days,
      salesLast30Days,
      salesStability,
      repaymentHistory
    ] = await Promise.all([
      storage.getShopSalesLast14Days(shopId),
      storage.getShopSalesLast30Days(shopId),
      storage.getShopSalesStability(shopId, 30),
      storage.getShopRepaymentHistory(shopId)
    ]);

    return {
      salesLast14Days,
      salesLast30Days,
      salesStability,
      businessTenure: shop.businessTenure || 0,
      repaymentHistory,
      kycLevel: shop.kycLevel || 'basic',
      shopStatus: shop.status
    };
  }

  /**
   * Calculate individual factor scores (0-100 each)
   */
  private calculateFactorScores(factors: RiskFactors) {
    return {
      salesPerformance: this.calculateSalesPerformanceScore(factors),
      salesStability: factors.salesStability, // Already 0-100 from storage
      repaymentHistory: this.calculateRepaymentHistoryScore(factors.repaymentHistory),
      businessTenure: this.calculateBusinessTenureScore(factors.businessTenure),
      kycLevel: this.calculateKycLevelScore(factors.kycLevel),
      liquidityRisk: this.calculateLiquidityRiskScore(factors)
    };
  }

  /**
   * Sales performance score based on recent revenue trends
   */
  private calculateSalesPerformanceScore(factors: RiskFactors): number {
    const { salesLast14Days, salesLast30Days } = factors;
    
    // Calculate monthly equivalent of 14-day sales
    const monthlyEquivalent14Days = (salesLast14Days / 14) * 30;
    
    // Growth trend indicator
    const growthTrend = salesLast30Days > 0 ? 
      (monthlyEquivalent14Days / salesLast30Days) : 1;
    
    // Base score from absolute sales volume (logarithmic scale)
    const baseScore = Math.min(80, Math.log10(salesLast30Days + 1) * 20);
    
    // Growth bonus/penalty
    let growthAdjustment = 0;
    if (growthTrend > 1.2) growthAdjustment = 20; // Strong growth
    else if (growthTrend > 1.05) growthAdjustment = 10; // Moderate growth
    else if (growthTrend < 0.8) growthAdjustment = -20; // Declining
    else if (growthTrend < 0.95) growthAdjustment = -10; // Slight decline
    
    return Math.max(0, Math.min(100, baseScore + growthAdjustment));
  }

  /**
   * Repayment history score
   */
  private calculateRepaymentHistoryScore(repaymentHistory: RiskFactors['repaymentHistory']): number {
    const { totalLoans, repaidOnTime, averageRepaymentDays } = repaymentHistory;
    
    if (totalLoans === 0) return 50; // Neutral for new borrowers
    
    const onTimeRate = repaidOnTime / totalLoans;
    const baseScore = onTimeRate * 100;
    
    // Penalty for late payments
    const expectedDays = 30; // Expected repayment term
    const daysPenalty = Math.max(0, (averageRepaymentDays - expectedDays) * 2);
    
    return Math.max(0, Math.min(100, baseScore - daysPenalty));
  }

  /**
   * Business tenure score (experience factor)
   */
  private calculateBusinessTenureScore(tenureMonths: number): number {
    if (tenureMonths < 3) return 20; // Very new
    if (tenureMonths < 6) return 40; // New
    if (tenureMonths < 12) return 60; // Moderate
    if (tenureMonths < 24) return 80; // Experienced
    return 100; // Very experienced (2+ years)
  }

  /**
   * KYC level score
   */
  private calculateKycLevelScore(kycLevel: string): number {
    switch (kycLevel) {
      case 'basic': return 40;
      case 'intermediate': return 70;
      case 'advanced': return 100;
      default: return 20;
    }
  }

  /**
   * Liquidity risk score based on cash flow patterns
   */
  private calculateLiquidityRiskScore(factors: RiskFactors): number {
    const { salesLast14Days, salesLast30Days } = factors;
    
    // Daily average sales
    const dailyAvg14 = salesLast14Days / 14;
    const dailyAvg30 = salesLast30Days / 30;
    
    // Consistency indicator (how close are the daily averages)
    const consistency = dailyAvg30 > 0 ? Math.min(dailyAvg14, dailyAvg30) / Math.max(dailyAvg14, dailyAvg30) : 0;
    
    // Higher consistency = lower liquidity risk = higher score
    return Math.max(0, Math.min(100, consistency * 100));
  }

  /**
   * Calculate overall weighted risk score
   */
  private calculateOverallRiskScore(factorScores: ReturnType<typeof this.calculateFactorScores>): number {
    const weights = {
      salesPerformance: 0.25,    // 25% - Recent sales performance
      salesStability: 0.20,      // 20% - Sales consistency
      repaymentHistory: 0.25,    // 25% - Past loan performance
      businessTenure: 0.10,      // 10% - Experience factor
      kycLevel: 0.10,           // 10% - Documentation quality
      liquidityRisk: 0.10       // 10% - Cash flow consistency
    };

    const weightedScore = 
      factorScores.salesPerformance * weights.salesPerformance +
      factorScores.salesStability * weights.salesStability +
      factorScores.repaymentHistory * weights.repaymentHistory +
      factorScores.businessTenure * weights.businessTenure +
      factorScores.kycLevel * weights.kycLevel +
      factorScores.liquidityRisk * weights.liquidityRisk;

    return Math.round(weightedScore);
  }

  /**
   * Assign risk cohort based on score
   */
  private assignCohort(riskScore: number): 'A' | 'B' | 'C' | 'D' {
    if (riskScore >= 80) return 'A'; // Prime (80-100)
    if (riskScore >= 65) return 'B'; // Good (65-79)
    if (riskScore >= 45) return 'C'; // Fair (45-64)
    return 'D'; // High Risk (0-44)
  }

  /**
   * Calculate maximum loan amount based on sales and cohort policy
   */
  private calculateMaxLoanAmount(factors: RiskFactors, policy: CohortPolicy): number {
    const { salesLast14Days, salesLast30Days } = factors;
    
    // Use the more conservative of 14-day or 30-day sales
    const baseSales = Math.min(salesLast14Days * 2, salesLast30Days); // 14-day * 2 ≈ monthly
    
    // Apply cohort multiplier
    const maxByRevenue = baseSales * Number(policy.maxLoanMultiplier);
    
    // Apply absolute limit
    const absoluteLimit = Number(policy.maxAbsoluteLoanLimit || Infinity);
    
    return Math.min(maxByRevenue, absoluteLimit);
  }

  /**
   * Calculate interest rate within cohort band
   */
  private calculateInterestRate(riskScore: number, policy: CohortPolicy): number {
    const minRate = Number(policy.interestRateMin);
    const maxRate = Number(policy.interestRateMax);
    
    // Linear interpolation within the band based on risk score
    // Higher risk score = lower interest rate (within the cohort)
    const cohortRange = this.getCohortRange(policy.cohort as any);
    const scoreWithinCohort = (riskScore - cohortRange.min) / (cohortRange.max - cohortRange.min);
    
    // Invert: higher score within cohort gets better rate
    const rate = maxRate - (scoreWithinCohort * (maxRate - minRate));
    
    return Math.round(rate * 10000) / 10000; // Round to 4 decimal places
  }

  /**
   * Calculate approval probability
   */
  private calculateApprovalProbability(riskScore: number, policy: CohortPolicy): number {
    return Number(policy.approvalRate) * 100; // Convert to percentage
  }

  /**
   * Get risk score range for each cohort
   */
  private getCohortRange(cohort: 'A' | 'B' | 'C' | 'D') {
    const ranges = {
      'A': { min: 80, max: 100 },
      'B': { min: 65, max: 79 },
      'C': { min: 45, max: 64 },
      'D': { min: 0, max: 44 }
    };
    return ranges[cohort];
  }

  /**
   * Generate human-readable reasoning for the decision
   */
  private generateReasoning(
    factorScores: ReturnType<typeof this.calculateFactorScores>,
    factors: RiskFactors,
    cohort: 'A' | 'B' | 'C' | 'D'
  ): string[] {
    const reasoning: string[] = [];

    // Overall cohort explanation
    const cohortNames = { A: 'Prime', B: 'Good', C: 'Fair', D: 'High Risk' };
    reasoning.push(`Assigned to ${cohortNames[cohort]} risk cohort based on overall assessment.`);

    // Sales performance
    if (factorScores.salesPerformance >= 70) {
      reasoning.push(`Strong sales performance: $${factors.salesLast30Days.toFixed(2)} in last 30 days.`);
    } else if (factorScores.salesPerformance >= 40) {
      reasoning.push(`Moderate sales performance needs improvement for better loan terms.`);
    } else {
      reasoning.push(`Low sales volume may limit loan capacity.`);
    }

    // Sales stability
    if (factorScores.salesStability >= 70) {
      reasoning.push('Consistent sales pattern demonstrates reliable cash flow.');
    } else if (factorScores.salesStability >= 40) {
      reasoning.push('Sales show some volatility but manageable risk.');
    } else {
      reasoning.push('Irregular sales pattern increases repayment risk.');
    }

    // Repayment history
    if (factors.repaymentHistory.totalLoans === 0) {
      reasoning.push('No previous loan history - treated as neutral risk factor.');
    } else if (factorScores.repaymentHistory >= 80) {
      reasoning.push('Excellent repayment history builds trust and creditworthiness.');
    } else if (factorScores.repaymentHistory >= 60) {
      reasoning.push('Good repayment record with minor delays.');
    } else {
      reasoning.push('Previous payment delays increase lending risk.');
    }

    // Business tenure
    if (factors.businessTenure >= 12) {
      reasoning.push(`Established business (${factors.businessTenure} months) reduces risk.`);
    } else if (factors.businessTenure >= 6) {
      reasoning.push('Moderately experienced business showing growth potential.');
    } else {
      reasoning.push('New business requires careful risk management.');
    }

    return reasoning;
  }
}

export const riskAssessmentEngine = new RiskAssessmentEngine();