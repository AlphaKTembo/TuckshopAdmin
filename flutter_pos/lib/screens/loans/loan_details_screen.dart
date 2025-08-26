import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../services/api_service.dart';
import '../../theme/app_theme.dart';

class LoanDetailsScreen extends StatefulWidget {
  final String loanId;

  const LoanDetailsScreen({
    Key? key,
    required this.loanId,
  }) : super(key: key);

  @override
  State<LoanDetailsScreen> createState() => _LoanDetailsScreenState();
}

class _LoanDetailsScreenState extends State<LoanDetailsScreen> {
  Map<String, dynamic>? _loan;
  List<Map<String, dynamic>> _repayments = [];
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadLoanDetails();
  }

  Future<void> _loadLoanDetails() async {
    setState(() => _isLoading = true);
    
    final apiService = context.read<ApiService>();
    
    try {
      final response = await apiService.get('/api/loans/${widget.loanId}');
      
      if (response.isSuccess) {
        setState(() {
          _loan = response.data;
          _repayments = List<Map<String, dynamic>>.from(
            response.data['repayments'] ?? []
          );
        });
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('Error loading loan: ${response.error}'),
              backgroundColor: AppTheme.errorColor,
            ),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Error: $e'),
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
    if (_isLoading) {
      return Scaffold(
        appBar: AppBar(title: const Text('Loan Details')),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_loan == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Loan Details')),
        body: const Center(
          child: Text('Loan not found'),
        ),
      );
    }

    final status = _loan!['status'] as String;
    final amount = double.tryParse(_loan!['amount'].toString()) ?? 0;
    final repaidAmount = double.tryParse(_loan!['repaidAmount'].toString()) ?? 0;
    final totalAmount = double.tryParse(_loan!['totalAmount'].toString()) ?? 0;
    final remainingAmount = totalAmount - repaidAmount;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Loan Details'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadLoanDetails,
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Status card
            _buildStatusCard(status, amount),
            const SizedBox(height: 16),

            // Progress card (for active loans)
            if (status == 'repaying' || status == 'disbursed') ...[
              _buildProgressCard(repaidAmount, totalAmount, remainingAmount),
              const SizedBox(height: 16),
            ],

            // Loan details
            _buildDetailsCard(),
            const SizedBox(height: 16),

            // Repayment history
            if (_repayments.isNotEmpty) ...[
              _buildRepaymentHistory(),
              const SizedBox(height: 16),
            ],

            // Action buttons
            if (status == 'repaying') ...[
              _buildActionButtons(),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildStatusCard(String status, double amount) {
    Color statusColor;
    IconData statusIcon;
    String statusText;
    
    switch (status) {
      case 'pending':
        statusColor = AppTheme.warningColor;
        statusIcon = Icons.pending;
        statusText = 'Under Review';
        break;
      case 'approved':
        statusColor = Colors.blue;
        statusIcon = Icons.check_circle;
        statusText = 'Approved';
        break;
      case 'disbursed':
        statusColor = AppTheme.successColor;
        statusIcon = Icons.payments;
        statusText = 'Disbursed';
        break;
      case 'repaying':
        statusColor = AppTheme.primaryColor;
        statusIcon = Icons.schedule;
        statusText = 'Repaying';
        break;
      case 'completed':
        statusColor = AppTheme.successColor;
        statusIcon = Icons.done_all;
        statusText = 'Completed';
        break;
      case 'defaulted':
        statusColor = AppTheme.errorColor;
        statusIcon = Icons.warning;
        statusText = 'Defaulted';
        break;
      default:
        statusColor = Colors.grey;
        statusIcon = Icons.help;
        statusText = status.toUpperCase();
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: [
            Icon(statusIcon, color: statusColor, size: 48),
            const SizedBox(height: 12),
            Text(
              statusText,
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: statusColor,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              '\$${amount.toStringAsFixed(2)}',
              style: const TextStyle(
                fontSize: 32,
                fontWeight: FontWeight.bold,
              ),
            ),
            Text(
              'Loan Amount',
              style: TextStyle(
                color: Colors.grey[600],
                fontSize: 14,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildProgressCard(double repaidAmount, double totalAmount, double remainingAmount) {
    final progress = totalAmount > 0 ? repaidAmount / totalAmount : 0;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Repayment Progress',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            
            LinearProgressIndicator(
              value: progress,
              backgroundColor: Colors.grey[300],
              valueColor: const AlwaysStoppedAnimation<Color>(AppTheme.primaryColor),
              minHeight: 8,
            ),
            const SizedBox(height: 16),

            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '\$${repaidAmount.toStringAsFixed(2)}',
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: AppTheme.successColor,
                      ),
                    ),
                    Text(
                      'Repaid',
                      style: TextStyle(color: Colors.grey[600], fontSize: 12),
                    ),
                  ],
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      '\$${remainingAmount.toStringAsFixed(2)}',
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: AppTheme.primaryColor,
                      ),
                    ),
                    Text(
                      'Remaining',
                      style: TextStyle(color: Colors.grey[600], fontSize: 12),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 8),
            
            Text(
              '${(progress * 100).toStringAsFixed(1)}% completed',
              style: TextStyle(
                color: Colors.grey[600],
                fontSize: 12,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildDetailsCard() {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Loan Details',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            
            _buildDetailRow('Principal Amount', '\$${_loan!['amount']}'),
            _buildDetailRow('Interest Rate', '${(double.parse(_loan!['interestRate'].toString()) * 100).toStringAsFixed(2)}% per month'),
            _buildDetailRow('Term', '${_loan!['termDays']} days'),
            _buildDetailRow('Total Amount', '\$${_loan!['totalAmount']}'),
            
            if (_loan!['applicationDate'] != null)
              _buildDetailRow('Applied', _formatDate(_loan!['applicationDate'])),
            
            if (_loan!['approvalDate'] != null)
              _buildDetailRow('Approved', _formatDate(_loan!['approvalDate'])),
            
            if (_loan!['disbursementDate'] != null)
              _buildDetailRow('Disbursed', _formatDate(_loan!['disbursementDate'])),
            
            if (_loan!['dueDate'] != null)
              _buildDetailRow('Due Date', _formatDate(_loan!['dueDate'])),
            
            if (_loan!['riskScore'] != null)
              _buildDetailRow('Risk Score', '${_loan!['riskScore']}/100'),
            
            if (_loan!['notes'] != null && _loan!['notes'].toString().isNotEmpty) ...[
              const SizedBox(height: 8),
              const Text(
                'Notes:',
                style: TextStyle(fontWeight: FontWeight.w500),
              ),
              const SizedBox(height: 4),
              Text(
                _loan!['notes'],
                style: TextStyle(color: Colors.grey[700]),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildRepaymentHistory() {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Repayment History',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            
            ..._repayments.map((repayment) {
              final amount = double.tryParse(repayment['amount'].toString()) ?? 0;
              final method = repayment['method'] ?? 'auto_deduction';
              final date = repayment['repaymentDate'];
              
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Row(
                  children: [
                    Icon(
                      method == 'auto_deduction' ? Icons.autorenew : Icons.payment,
                      color: AppTheme.successColor,
                      size: 20,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '\$${amount.toStringAsFixed(2)}',
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          Text(
                            method == 'auto_deduction' ? 'Auto Deduction' : 'Manual Payment',
                            style: TextStyle(
                              color: Colors.grey[600],
                              fontSize: 12,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Text(
                      _formatDate(date),
                      style: TextStyle(
                        color: Colors.grey[600],
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              );
            }).toList(),
          ],
        ),
      ),
    );
  }

  Widget _buildActionButtons() {
    return Column(
      children: [
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            onPressed: () {
              // TODO: Implement manual repayment
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Manual repayment feature coming soon'),
                ),
              );
            },
            icon: const Icon(Icons.payment),
            label: const Text('Make Manual Payment'),
          ),
        ),
        const SizedBox(height: 8),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            onPressed: () {
              // TODO: Implement early repayment
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Early repayment option coming soon'),
                ),
              );
            },
            icon: const Icon(Icons.flash_on),
            label: const Text('Pay Off Early'),
          ),
        ),
      ],
    );
  }

  Widget _buildDetailRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(color: Colors.grey[600]),
          ),
          Text(
            value,
            style: const TextStyle(fontWeight: FontWeight.w500),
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