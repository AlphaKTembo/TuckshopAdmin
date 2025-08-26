import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../../services/api_service.dart';
import '../../theme/app_theme.dart';

class LoanApplicationScreen extends StatefulWidget {
  final double maxAmount;

  const LoanApplicationScreen({
    Key? key,
    required this.maxAmount,
  }) : super(key: key);

  @override
  State<LoanApplicationScreen> createState() => _LoanApplicationScreenState();
}

class _LoanApplicationScreenState extends State<LoanApplicationScreen> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _purposeController = TextEditingController();
  
  int _selectedTermDays = 30;
  String _selectedPurpose = 'inventory';
  bool _isSubmitting = false;
  double _estimatedInterest = 0;
  double _totalRepayment = 0;

  final List<int> _termOptions = [30, 60, 90, 120];
  final Map<String, String> _purposeOptions = {
    'inventory': 'Stock/Inventory Purchase',
    'equipment': 'Equipment & Machinery',
    'expansion': 'Business Expansion',
    'working_capital': 'Working Capital',
    'other': 'Other Business Needs',
  };

  @override
  void initState() {
    super.initState();
    _amountController.addListener(_calculateEstimates);
  }

  @override
  void dispose() {
    _amountController.dispose();
    _purposeController.dispose();
    super.dispose();
  }

  void _calculateEstimates() {
    final amount = double.tryParse(_amountController.text) ?? 0;
    if (amount > 0) {
      // Calculate interest: 2.5% per month
      final monthlyRate = 0.025;
      final months = _selectedTermDays / 30;
      final interest = amount * monthlyRate * months;
      
      setState(() {
        _estimatedInterest = interest;
        _totalRepayment = amount + interest;
      });
    } else {
      setState(() {
        _estimatedInterest = 0;
        _totalRepayment = 0;
      });
    }
  }

  Future<void> _submitApplication() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isSubmitting = true);

    final apiService = context.read<ApiService>();
    final amount = double.parse(_amountController.text);

    final applicationData = {
      'amount': amount,
      'termDays': _selectedTermDays,
      'interestRate': 0.025, // 2.5% monthly
      'totalAmount': _totalRepayment,
      'notes': 'Purpose: ${_purposeOptions[_selectedPurpose]}\n${_purposeController.text.trim()}',
    };

    try {
      final response = await apiService.post('/api/loans', applicationData);

      if (response.isSuccess && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Loan application submitted successfully!'),
            backgroundColor: AppTheme.successColor,
          ),
        );
        Navigator.pop(context, true);
      } else if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(response.error ?? 'Failed to submit application'),
            backgroundColor: AppTheme.errorColor,
          ),
        );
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
        setState(() => _isSubmitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Apply for Loan'),
      ),
      body: Form(
        key: _formKey,
        child: Column(
          children: [
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Loan amount
                    const Text(
                      'Loan Amount',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 8),
                    TextFormField(
                      controller: _amountController,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      inputFormatters: [
                        FilteringTextInputFormatter.allow(RegExp(r'^\d+\.?\d{0,2}')),
                      ],
                      decoration: InputDecoration(
                        prefixText: '\$ ',
                        hintText: '0.00',
                        helperText: 'Maximum: \$${widget.maxAmount.toStringAsFixed(2)}',
                        border: const OutlineInputBorder(),
                      ),
                      validator: (value) {
                        if (value == null || value.isEmpty) {
                          return 'Please enter loan amount';
                        }
                        final amount = double.tryParse(value);
                        if (amount == null || amount <= 0) {
                          return 'Please enter a valid amount';
                        }
                        if (amount > widget.maxAmount) {
                          return 'Amount exceeds maximum limit';
                        }
                        if (amount < 50) {
                          return 'Minimum loan amount is \$50';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: 24),

                    // Loan term
                    const Text(
                      'Loan Term',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      children: _termOptions.map((days) {
                        final isSelected = _selectedTermDays == days;
                        return ChoiceChip(
                          label: Text('${days} days'),
                          selected: isSelected,
                          onSelected: (selected) {
                            if (selected) {
                              setState(() {
                                _selectedTermDays = days;
                                _calculateEstimates();
                              });
                            }
                          },
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 24),

                    // Purpose
                    const Text(
                      'Purpose of Loan',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      value: _selectedPurpose,
                      decoration: const InputDecoration(
                        border: OutlineInputBorder(),
                      ),
                      items: _purposeOptions.entries.map((entry) {
                        return DropdownMenuItem(
                          value: entry.key,
                          child: Text(entry.value),
                        );
                      }).toList(),
                      onChanged: (value) {
                        setState(() {
                          _selectedPurpose = value!;
                        });
                      },
                    ),
                    const SizedBox(height: 16),

                    // Additional details
                    TextFormField(
                      controller: _purposeController,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        labelText: 'Additional Details (Optional)',
                        hintText: 'Describe how you plan to use the loan...',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 24),

                    // Loan summary
                    if (_totalRepayment > 0) ...[
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: AppTheme.primaryColor.withOpacity(0.1),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: AppTheme.primaryColor.withOpacity(0.3),
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Loan Summary',
                              style: TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 16,
                              ),
                            ),
                            const SizedBox(height: 12),
                            _buildSummaryRow('Principal Amount', '\$${_amountController.text}'),
                            _buildSummaryRow('Interest (2.5%/month)', '\$${_estimatedInterest.toStringAsFixed(2)}'),
                            _buildSummaryRow('Term', '$_selectedTermDays days'),
                            const Divider(),
                            _buildSummaryRow(
                              'Total Repayment', 
                              '\$${_totalRepayment.toStringAsFixed(2)}',
                              isTotal: true,
                            ),
                            const SizedBox(height: 8),
                            Text(
                              'Daily deduction: \$${(_totalRepayment / _selectedTermDays).toStringAsFixed(2)}',
                              style: TextStyle(
                                color: Colors.grey[600],
                                fontSize: 12,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 24),
                    ],

                    // Terms and conditions
                    Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: Colors.orange[50],
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: Colors.orange[200]!),
                      ),
                      child: const Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Important Terms:',
                            style: TextStyle(fontWeight: FontWeight.bold),
                          ),
                          SizedBox(height: 8),
                          Text('• Automatic daily deduction from sales'),
                          Text('• Interest rate: 2.5% per month'),
                          Text('• Early repayment allowed with no penalty'),
                          Text('• Funds will be disbursed to your account'),
                          Text('• Default may affect future loan eligibility'),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // Submit button
            Container(
              padding: const EdgeInsets.all(16),
              child: SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: _isSubmitting ? null : _submitApplication,
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.all(16),
                  ),
                  child: _isSubmitting
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            valueColor: AlwaysStoppedAnimation<Color>(Colors.white),
                          ),
                        )
                      : const Text('Submit Application'),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSummaryRow(String label, String value, {bool isTotal = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              fontWeight: isTotal ? FontWeight.bold : FontWeight.normal,
              fontSize: isTotal ? 14 : 13,
            ),
          ),
          Text(
            value,
            style: TextStyle(
              fontWeight: isTotal ? FontWeight.bold : FontWeight.w500,
              fontSize: isTotal ? 14 : 13,
            ),
          ),
        ],
      ),
    );
  }
}