import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../../services/transaction_service.dart';
import '../../models/transaction.dart';
import '../../theme/app_theme.dart';

class TransactionsScreen extends StatefulWidget {
  const TransactionsScreen({Key? key}) : super(key: key);

  @override
  State<TransactionsScreen> createState() => _TransactionsScreenState();
}

class _TransactionsScreenState extends State<TransactionsScreen> {
  TransactionStatus? _selectedStatus;
  TransactionType? _selectedType;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Sales History'),
        actions: [
          PopupMenuButton(
            icon: const Icon(Icons.filter_list),
            itemBuilder: (context) => [
              const PopupMenuItem(
                value: 'status',
                child: Text('Filter by Status'),
              ),
              const PopupMenuItem(
                value: 'type',
                child: Text('Filter by Type'),
              ),
              const PopupMenuItem(
                value: 'clear',
                child: Text('Clear Filters'),
              ),
            ],
            onSelected: (value) {
              if (value == 'status') {
                _showStatusFilter();
              } else if (value == 'type') {
                _showTypeFilter();
              } else if (value == 'clear') {
                setState(() {
                  _selectedStatus = null;
                  _selectedType = null;
                });
              }
            },
          ),
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: () => context.read<TransactionService>().loadTransactions(),
          ),
        ],
      ),
      body: Column(
        children: [
          // Filter indicators
          if (_selectedStatus != null || _selectedType != null)
            Container(
              padding: const EdgeInsets.all(16),
              color: Colors.blue[50],
              child: Row(
                children: [
                  const Icon(Icons.filter_list, color: Colors.blue),
                  const SizedBox(width: 8),
                  const Text('Filters: '),
                  if (_selectedStatus != null) ...[
                    Chip(
                      label: Text(_getStatusLabel(_selectedStatus!)),
                      onDeleted: () {
                        setState(() {
                          _selectedStatus = null;
                        });
                      },
                    ),
                    const SizedBox(width: 8),
                  ],
                  if (_selectedType != null) ...[
                    Chip(
                      label: Text(_getTypeLabel(_selectedType!)),
                      onDeleted: () {
                        setState(() {
                          _selectedType = null;
                        });
                      },
                    ),
                  ],
                ],
              ),
            ),

          // Transaction list
          Expanded(
            child: Consumer<TransactionService>(
              builder: (context, transactionService, _) {
                if (transactionService.isLoading) {
                  return const Center(child: CircularProgressIndicator());
                }

                if (transactionService.error != null) {
                  return Center(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.error, size: 64, color: Colors.red),
                        const SizedBox(height: 16),
                        Text('Error: ${transactionService.error}'),
                        const SizedBox(height: 16),
                        ElevatedButton(
                          onPressed: () => transactionService.loadTransactions(),
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  );
                }

                final transactions = _getFilteredTransactions(transactionService.transactions);

                if (transactions.isEmpty) {
                  return const Center(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.receipt, size: 64, color: Colors.grey),
                        SizedBox(height: 16),
                        Text(
                          'No transactions found',
                          style: TextStyle(fontSize: 18, color: Colors.grey),
                        ),
                      ],
                    ),
                  );
                }

                return ListView.builder(
                  itemCount: transactions.length,
                  itemBuilder: (context, index) {
                    final transaction = transactions[index];
                    return TransactionTile(transaction: transaction);
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  List<Transaction> _getFilteredTransactions(List<Transaction> transactions) {
    var filtered = transactions;

    if (_selectedStatus != null) {
      filtered = filtered.where((t) => t.status == _selectedStatus).toList();
    }

    if (_selectedType != null) {
      filtered = filtered.where((t) => t.type == _selectedType).toList();
    }

    return filtered;
  }

  void _showStatusFilter() {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Filter by Status'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: TransactionStatus.values.map((status) {
            return RadioListTile<TransactionStatus>(
              title: Text(_getStatusLabel(status)),
              value: status,
              groupValue: _selectedStatus,
              onChanged: (value) {
                setState(() {
                  _selectedStatus = value;
                });
                Navigator.pop(context);
              },
            );
          }).toList(),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
        ],
      ),
    );
  }

  void _showTypeFilter() {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Filter by Type'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: TransactionType.values.map((type) {
            return RadioListTile<TransactionType>(
              title: Text(_getTypeLabel(type)),
              value: type,
              groupValue: _selectedType,
              onChanged: (value) {
                setState(() {
                  _selectedType = value;
                });
                Navigator.pop(context);
              },
            );
          }).toList(),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
        ],
      ),
    );
  }

  String _getStatusLabel(TransactionStatus status) {
    switch (status) {
      case TransactionStatus.pending:
        return 'Pending';
      case TransactionStatus.completed:
        return 'Completed';
      case TransactionStatus.failed:
        return 'Failed';
      case TransactionStatus.refunded:
        return 'Refunded';
    }
  }

  String _getTypeLabel(TransactionType type) {
    switch (type) {
      case TransactionType.sale:
        return 'Sale';
      case TransactionType.airtime:
        return 'Airtime';
      case TransactionType.data:
        return 'Data';
      case TransactionType.mobileMoney:
        return 'Mobile Money';
    }
  }
}

class TransactionTile extends StatelessWidget {
  final Transaction transaction;

  const TransactionTile({Key? key, required this.transaction}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: _getStatusColor().withOpacity(0.1),
          child: Icon(
            _getTypeIcon(),
            color: _getStatusColor(),
          ),
        ),
        title: Text(
          '#${transaction.id.substring(0, 8)}',
          style: const TextStyle(fontWeight: FontWeight.bold),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '${_getTypeLabel()} • ${DateFormat('MMM dd, yyyy HH:mm').format(transaction.createdAt)}',
            ),
            if (transaction.description != null)
              Text(
                transaction.description!,
                style: TextStyle(color: Colors.grey[600]),
              ),
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: _getStatusColor().withOpacity(0.1),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    _getStatusLabel(),
                    style: TextStyle(
                      fontSize: 10,
                      color: _getStatusColor(),
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                if (transaction.items.isNotEmpty) ...[
                  const SizedBox(width: 8),
                  Text(
                    '${transaction.items.length} items',
                    style: TextStyle(
                      fontSize: 12,
                      color: Colors.grey[600],
                    ),
                  ),
                ],
              ],
            ),
          ],
        ),
        trailing: Text(
          '\$${transaction.amount.toStringAsFixed(2)}',
          style: TextStyle(
            fontWeight: FontWeight.bold,
            fontSize: 16,
            color: _getStatusColor(),
          ),
        ),
        onTap: () {
          _showTransactionDetails(context);
        },
      ),
    );
  }

  Color _getStatusColor() {
    switch (transaction.status) {
      case TransactionStatus.pending:
        return AppTheme.warningColor;
      case TransactionStatus.completed:
        return AppTheme.successColor;
      case TransactionStatus.failed:
        return AppTheme.errorColor;
      case TransactionStatus.refunded:
        return Colors.orange;
    }
  }

  IconData _getTypeIcon() {
    switch (transaction.type) {
      case TransactionType.sale:
        return Icons.shopping_cart;
      case TransactionType.airtime:
        return Icons.phone;
      case TransactionType.data:
        return Icons.wifi;
      case TransactionType.mobileMoney:
        return Icons.account_balance_wallet;
    }
  }

  String _getTypeLabel() {
    switch (transaction.type) {
      case TransactionType.sale:
        return 'Sale';
      case TransactionType.airtime:
        return 'Airtime';
      case TransactionType.data:
        return 'Data';
      case TransactionType.mobileMoney:
        return 'Mobile Money';
    }
  }

  String _getStatusLabel() {
    switch (transaction.status) {
      case TransactionStatus.pending:
        return 'Pending';
      case TransactionStatus.completed:
        return 'Completed';
      case TransactionStatus.failed:
        return 'Failed';
      case TransactionStatus.refunded:
        return 'Refunded';
    }
  }

  void _showTransactionDetails(BuildContext context) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Transaction #${transaction.id.substring(0, 8)}'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _buildDetailRow('Type', _getTypeLabel()),
              _buildDetailRow('Status', _getStatusLabel()),
              _buildDetailRow('Amount', '\$${transaction.amount.toStringAsFixed(2)}'),
              _buildDetailRow('Payment Method', _getPaymentMethodLabel()),
              _buildDetailRow('Date', DateFormat('MMM dd, yyyy HH:mm').format(transaction.createdAt)),
              if (transaction.description != null)
                _buildDetailRow('Description', transaction.description!),
              if (transaction.reference != null)
                _buildDetailRow('Reference', transaction.reference!),
              if (transaction.commission != null)
                _buildDetailRow('Commission', '\$${transaction.commission!.toStringAsFixed(2)}'),
              
              if (transaction.items.isNotEmpty) ...[
                const SizedBox(height: 16),
                const Text(
                  'Items:',
                  style: TextStyle(fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 8),
                ...transaction.items.map((item) => Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text('${item.productName} x${item.quantity}'),
                      ),
                      Text('\$${item.totalPrice.toStringAsFixed(2)}'),
                    ],
                  ),
                )).toList(),
              ],
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  Widget _buildDetailRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 100,
            child: Text(
              '$label:',
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
          ),
          Expanded(child: Text(value)),
        ],
      ),
    );
  }

  String _getPaymentMethodLabel() {
    switch (transaction.paymentMethod) {
      case PaymentMethod.cash:
        return 'Cash';
      case PaymentMethod.card:
        return 'Card';
      case PaymentMethod.mobileMoney:
        return 'Mobile Money';
      case PaymentMethod.credit:
        return 'Credit';
    }
  }
}