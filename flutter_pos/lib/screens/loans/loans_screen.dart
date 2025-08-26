import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../services/api_service.dart';
import '../../theme/app_theme.dart';
import 'loan_application_screen.dart';
import 'loan_details_screen.dart';

class LoansScreen extends StatefulWidget {
  const LoansScreen({Key? key}) : super(key: key);

  @override
  State<LoansScreen> createState() => _LoansScreenState();
}

class _LoansScreenState extends State<LoansScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  List<Map<String, dynamic>> _loans = [];
  Map<String, dynamic>? _loanEligibility;
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _loadData();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() => _isLoading = true);
    
    final apiService = context.read<ApiService>();
    
    try {
      // Load loans and eligibility in parallel
      final results = await Future.wait([
        apiService.get('/api/loans'),
        apiService.get('/api/shop/loan-eligibility'),
      ]);

      if (results[0].isSuccess) {
        _loans = List<Map<String, dynamic>>.from(results[0].data);
      }
      
      if (results[1].isSuccess) {
        _loanEligibility = results[1].data;
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Error loading loans: $e'),
            backgroundColor: AppTheme.errorColor,
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Loans & Financing'),
        bottom: TabBar(
          controller: _tabController,
          tabs: const [
            Tab(text: 'Active Loans'),
            Tab(text: 'Apply'),
            Tab(text: 'History'),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadData,
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : TabBarView(
              controller: _tabController,
              children: [
                _buildActiveLoansTab(),
                _buildApplyTab(),
                _buildHistoryTab(),
              ],
            ),
    );
  }

  Widget _buildActiveLoansTab() {
    final activeLoans = _loans.where((loan) => 
      loan['status'] == 'disbursed' || loan['status'] == 'repaying'
    ).toList();

    if (activeLoans.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.account_balance_wallet_outlined,
              size: 64,
              color: Colors.grey[400],
            ),
            const SizedBox(height: 16),
            Text(
              'No Active Loans',
              style: TextStyle(
                fontSize: 18,
                color: Colors.grey[600],
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Apply for a loan to grow your business',
              style: TextStyle(color: Colors.grey[500]),
            ),
            const SizedBox(height: 24),
            ElevatedButton.icon(
              onPressed: () => _tabController.animateTo(1),
              icon: const Icon(Icons.add),
              label: const Text('Apply for Loan'),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: activeLoans.length,
        itemBuilder: (context, index) {
          final loan = activeLoans[index];
          return _buildLoanCard(loan);
        },
      ),
    );
  }

  Widget _buildApplyTab() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Eligibility status
          if (_loanEligibility != null) ...[
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: _loanEligibility!['isEligible'] 
                    ? AppTheme.successColor.withOpacity(0.1)
                    : AppTheme.warningColor.withOpacity(0.1),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: _loanEligibility!['isEligible'] 
                      ? AppTheme.successColor.withOpacity(0.3)
                      : AppTheme.warningColor.withOpacity(0.3),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(
                        _loanEligibility!['isEligible'] 
                            ? Icons.check_circle
                            : Icons.info,
                        color: _loanEligibility!['isEligible'] 
                            ? AppTheme.successColor
                            : AppTheme.warningColor,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        _loanEligibility!['isEligible'] 
                            ? 'Loan Eligible' 
                            : 'Not Eligible Yet',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          color: _loanEligibility!['isEligible'] 
                              ? AppTheme.successColor
                              : AppTheme.warningColor,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (_loanEligibility!['isEligible']) ...[
                    Text(
                      'Maximum loan amount: \$${_loanEligibility!['maxAmount']}',
                      style: const TextStyle(fontWeight: FontWeight.w500),
                    ),
                    Text(
                      'Risk score: ${_loanEligibility!['riskScore']}/100',
                      style: TextStyle(color: Colors.grey[600]),
                    ),
                  ] else ...[
                    Text(
                      _loanEligibility!['reason'] ?? 'Requirements not met',
                      style: TextStyle(color: Colors.grey[700]),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 24),
          ],

          // Loan benefits
          const Text(
            'Loan Benefits',
            style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 12),
          _buildBenefitItem(
            Icons.speed,
            'Quick Approval',
            'Get approved in minutes based on your sales data',
          ),
          _buildBenefitItem(
            Icons.percent,
            'Competitive Rates',
            'Interest rates as low as 2.5% per month',
          ),
          _buildBenefitItem(
            Icons.payment,
            'Flexible Repayment',
            'Automatic deduction from daily sales',
          ),
          _buildBenefitItem(
            Icons.trending_up,
            'Grow Your Business',
            'Use funds for inventory, equipment, or expansion',
          ),
          const SizedBox(height: 32),

          // Apply button
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              onPressed: _loanEligibility?['isEligible'] == true
                  ? () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (context) => LoanApplicationScreen(
                            maxAmount: double.tryParse(_loanEligibility!['maxAmount'].toString()) ?? 0,
                          ),
                        ),
                      ).then((_) => _loadData());
                    }
                  : null,
              icon: const Icon(Icons.assignment),
              label: const Text('Apply for Loan'),
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.all(16),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildHistoryTab() {
    final historyLoans = _loans.where((loan) => 
      loan['status'] == 'completed' || loan['status'] == 'defaulted' || loan['status'] == 'pending'
    ).toList();

    if (historyLoans.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.history,
              size: 64,
              color: Colors.grey[400],
            ),
            const SizedBox(height: 16),
            Text(
              'No Loan History',
              style: TextStyle(
                fontSize: 18,
                color: Colors.grey[600],
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: historyLoans.length,
        itemBuilder: (context, index) {
          final loan = historyLoans[index];
          return _buildLoanCard(loan);
        },
      ),
    );
  }

  Widget _buildLoanCard(Map<String, dynamic> loan) {
    final status = loan['status'] as String;
    final amount = double.tryParse(loan['amount'].toString()) ?? 0;
    final repaidAmount = double.tryParse(loan['repaidAmount'].toString()) ?? 0;
    final totalAmount = double.tryParse(loan['totalAmount'].toString()) ?? 0;

    Color statusColor;
    IconData statusIcon;
    
    switch (status) {
      case 'pending':
        statusColor = AppTheme.warningColor;
        statusIcon = Icons.pending;
        break;
      case 'approved':
        statusColor = Colors.blue;
        statusIcon = Icons.check_circle;
        break;
      case 'disbursed':
        statusColor = AppTheme.successColor;
        statusIcon = Icons.payments;
        break;
      case 'repaying':
        statusColor = AppTheme.primaryColor;
        statusIcon = Icons.schedule;
        break;
      case 'completed':
        statusColor = AppTheme.successColor;
        statusIcon = Icons.done_all;
        break;
      case 'defaulted':
        statusColor = AppTheme.errorColor;
        statusIcon = Icons.warning;
        break;
      default:
        statusColor = Colors.grey;
        statusIcon = Icons.help;
    }

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: InkWell(
        onTap: () {
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (context) => LoanDetailsScreen(loanId: loan['id']),
            ),
          );
        },
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(statusIcon, color: statusColor, size: 20),
                  const SizedBox(width: 8),
                  Text(
                    status.toUpperCase(),
                    style: TextStyle(
                      color: statusColor,
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                    ),
                  ),
                  const Spacer(),
                  Text(
                    '\$${amount.toStringAsFixed(2)}',
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 18,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              
              if (status == 'repaying' || status == 'completed') ...[
                LinearProgressIndicator(
                  value: totalAmount > 0 ? repaidAmount / totalAmount : 0,
                  backgroundColor: Colors.grey[300],
                  valueColor: AlwaysStoppedAnimation<Color>(statusColor),
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Repaid: \$${repaidAmount.toStringAsFixed(2)}',
                      style: TextStyle(color: Colors.grey[600], fontSize: 12),
                    ),
                    Text(
                      'Total: \$${totalAmount.toStringAsFixed(2)}',
                      style: TextStyle(color: Colors.grey[600], fontSize: 12),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
              ],

              Row(
                children: [
                  Icon(Icons.calendar_today, size: 16, color: Colors.grey[600]),
                  const SizedBox(width: 4),
                  Text(
                    'Applied: ${_formatDate(loan['applicationDate'])}',
                    style: TextStyle(color: Colors.grey[600], fontSize: 12),
                  ),
                  const Spacer(),
                  if (loan['dueDate'] != null) ...[
                    Icon(Icons.schedule, size: 16, color: Colors.grey[600]),
                    const SizedBox(width: 4),
                    Text(
                      'Due: ${_formatDate(loan['dueDate'])}',
                      style: TextStyle(color: Colors.grey[600], fontSize: 12),
                    ),
                  ],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildBenefitItem(IconData icon, String title, String description) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: AppTheme.primaryColor.withOpacity(0.1),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(icon, color: AppTheme.primaryColor, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  description,
                  style: TextStyle(
                    color: Colors.grey[600],
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  String _formatDate(String? dateStr) {
    if (dateStr == null) return '';
    try {
      final date = DateTime.parse(dateStr);
      return '${date.day}/${date.month}/${date.year}';
    } catch (e) {
      return dateStr;
    }
  }
}