import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../services/api_service.dart';
import '../../theme/app_theme.dart';

class BranchDetailsScreen extends StatefulWidget {
  final String branchId;

  const BranchDetailsScreen({
    Key? key,
    required this.branchId,
  }) : super(key: key);

  @override
  State<BranchDetailsScreen> createState() => _BranchDetailsScreenState();
}

class _BranchDetailsScreenState extends State<BranchDetailsScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  Map<String, dynamic>? _branch;
  Map<String, dynamic>? _analytics;
  List<Map<String, dynamic>> _transactions = [];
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
      // Load branch details and analytics in parallel
      final results = await Future.wait([
        apiService.get('/api/branches/${widget.branchId}'),
        apiService.get('/api/branches/${widget.branchId}/analytics'),
      ]);

      if (results[0].isSuccess) {
        _branch = results[0].data;
      }
      
      if (results[1].isSuccess) {
        _analytics = results[1].data;
      }

      // Load branch transactions
      final transactionsResponse = await apiService.get('/api/transactions?branchId=${widget.branchId}');
      if (transactionsResponse.isSuccess) {
        _transactions = List<Map<String, dynamic>>.from(transactionsResponse.data);
      }

    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Error loading branch: $e'),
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
        appBar: AppBar(title: const Text('Branch Details')),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_branch == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Branch Details')),
        body: const Center(
          child: Text('Branch not found'),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: Text(_branch!['name'] ?? 'Branch Details'),
        bottom: TabBar(
          controller: _tabController,
          tabs: const [
            Tab(text: 'Overview'),
            Tab(text: 'Analytics'),
            Tab(text: 'Transactions'),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadData,
          ),
        ],
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          _buildOverviewTab(),
          _buildAnalyticsTab(),
          _buildTransactionsTab(),
        ],
      ),
    );
  }

  Widget _buildOverviewTab() {
    final status = _branch!['status'] as String;
    final totalSales = double.tryParse(_branch!['totalSales']?.toString() ?? '0') ?? 0;
    final monthlyTarget = double.tryParse(_branch!['monthlyTarget']?.toString() ?? '0') ?? 0;

    Color statusColor;
    IconData statusIcon;
    
    switch (status) {
      case 'active':
        statusColor = AppTheme.successColor;
        statusIcon = Icons.check_circle;
        break;
      case 'inactive':
        statusColor = Colors.grey;
        statusIcon = Icons.pause_circle;
        break;
      case 'suspended':
        statusColor = AppTheme.errorColor;
        statusIcon = Icons.warning;
        break;
      default:
        statusColor = Colors.grey;
        statusIcon = Icons.help;
    }

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Status card
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                children: [
                  Icon(statusIcon, color: statusColor, size: 48),
                  const SizedBox(height: 12),
                  Text(
                    status.toUpperCase(),
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                      color: statusColor,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '\$${totalSales.toStringAsFixed(2)}',
                    style: const TextStyle(
                      fontSize: 32,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    'Total Sales',
                    style: TextStyle(
                      color: Colors.grey[600],
                      fontSize: 14,
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),

          // Branch details
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Branch Information',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 16),
                  
                  _buildDetailRow('Name', _branch!['name'] ?? 'N/A'),
                  if (_branch!['description'] != null)
                    _buildDetailRow('Description', _branch!['description']),
                  _buildDetailRow('Address', _branch!['address'] ?? 'N/A'),
                  _buildDetailRow('City', _branch!['city'] ?? 'N/A'),
                  _buildDetailRow('Country', _branch!['country'] ?? 'N/A'),
                  if (_branch!['phone'] != null)
                    _buildDetailRow('Phone', _branch!['phone']),
                  _buildDetailRow('Monthly Target', '\$${monthlyTarget.toStringAsFixed(2)}'),
                  _buildDetailRow('Created', _formatDate(_branch!['createdAt'])),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),

          // Quick actions
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Quick Actions',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 16),
                  
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () {
                            // TODO: Navigate to products for this branch
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('Branch products view coming soon'),
                              ),
                            );
                          },
                          icon: const Icon(Icons.inventory),
                          label: const Text('Products'),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () {
                            // TODO: Navigate to staff management
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('Staff management coming soon'),
                              ),
                            );
                          },
                          icon: const Icon(Icons.people),
                          label: const Text('Staff'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAnalyticsTab() {
    if (_analytics == null) {
      return const Center(
        child: Text('Analytics not available'),
      );
    }

    final totalSales = double.tryParse(_analytics!['totalSales']?.toString() ?? '0') ?? 0;
    final todaySales = double.tryParse(_analytics!['todaySales']?.toString() ?? '0') ?? 0;
    final monthlySales = double.tryParse(_analytics!['monthlySales']?.toString() ?? '0') ?? 0;
    final totalTransactions = _analytics!['totalTransactions'] ?? 0;
    final todayTransactions = _analytics!['todayTransactions'] ?? 0;
    final monthlyTransactions = _analytics!['monthlyTransactions'] ?? 0;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Sales metrics
          const Text(
            'Sales Performance',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 16),
          
          Row(
            children: [
              Expanded(
                child: _buildMetricCard(
                  'Today\'s Sales',
                  '\$${todaySales.toStringAsFixed(2)}',
                  '$todayTransactions transactions',
                  AppTheme.primaryColor,
                  Icons.today,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _buildMetricCard(
                  'Monthly Sales',
                  '\$${monthlySales.toStringAsFixed(2)}',
                  '$monthlyTransactions transactions',
                  AppTheme.successColor,
                  Icons.calendar_month,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          
          _buildMetricCard(
            'Total Sales',
            '\$${totalSales.toStringAsFixed(2)}',
            '$totalTransactions total transactions',
            Colors.purple,
            Icons.trending_up,
            isWide: true,
          ),
          const SizedBox(height: 24),

          // Performance insights
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Performance Insights',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 16),
                  
                  if (todayTransactions > 0) ...[
                    _buildInsightRow(
                      'Average Transaction',
                      '\$${(todaySales / todayTransactions).toStringAsFixed(2)}',
                      'Today',
                    ),
                  ],
                  
                  if (monthlyTransactions > 0) ...[
                    _buildInsightRow(
                      'Monthly Average',
                      '\$${(monthlySales / monthlyTransactions).toStringAsFixed(2)}',
                      'Per transaction',
                    ),
                  ],
                  
                  if (totalTransactions > 0) ...[
                    _buildInsightRow(
                      'Overall Average',
                      '\$${(totalSales / totalTransactions).toStringAsFixed(2)}',
                      'All time',
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTransactionsTab() {
    if (_transactions.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.receipt_long,
              size: 64,
              color: Colors.grey[400],
            ),
            const SizedBox(height: 16),
            Text(
              'No Transactions',
              style: TextStyle(
                fontSize: 18,
                color: Colors.grey[600],
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'This branch hasn\'t processed any transactions yet',
              style: TextStyle(color: Colors.grey[500]),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: _transactions.length,
        itemBuilder: (context, index) {
          final transaction = _transactions[index];
          return _buildTransactionCard(transaction);
        },
      ),
    );
  }

  Widget _buildMetricCard(
    String title,
    String value,
    String subtitle,
    Color color,
    IconData icon, {
    bool isWide = false,
  }) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: isWide
            ? Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: color.withOpacity(0.1),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Icon(icon, color: color, size: 24),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          title,
                          style: TextStyle(
                            color: Colors.grey[600],
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          value,
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        Text(
                          subtitle,
                          style: TextStyle(
                            color: Colors.grey[600],
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              )
            : Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(icon, color: color, size: 20),
                      const SizedBox(width: 8),
                      Text(
                        title,
                        style: TextStyle(
                          color: Colors.grey[600],
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    value,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    subtitle,
                    style: TextStyle(
                      color: Colors.grey[600],
                      fontSize: 11,
                    ),
                  ),
                ],
              ),
      ),
    );
  }

  Widget _buildTransactionCard(Map<String, dynamic> transaction) {
    final amount = double.tryParse(transaction['amount'].toString()) ?? 0;
    final status = transaction['status'] as String;
    final type = transaction['type'] as String;

    Color statusColor;
    switch (status) {
      case 'completed':
        statusColor = AppTheme.successColor;
        break;
      case 'pending':
        statusColor = AppTheme.warningColor;
        break;
      case 'failed':
        statusColor = AppTheme.errorColor;
        break;
      default:
        statusColor = Colors.grey;
    }

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: statusColor.withOpacity(0.1),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Icon(
                type == 'sale' ? Icons.point_of_sale : Icons.payment,
                color: statusColor,
                size: 20,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    type.toUpperCase(),
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                    ),
                  ),
                  Text(
                    '\$${amount.toStringAsFixed(2)}',
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  Text(
                    _formatDate(transaction['createdAt']),
                    style: TextStyle(
                      color: Colors.grey[600],
                      fontSize: 11,
                    ),
                  ),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(
                color: statusColor.withOpacity(0.1),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                status.toUpperCase(),
                style: TextStyle(
                  color: statusColor,
                  fontSize: 10,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ],
        ),
      ),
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

  Widget _buildInsightRow(String label, String value, String subtitle) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(color: Colors.grey[600]),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                value,
                style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 16,
                ),
              ),
              Text(
                subtitle,
                style: TextStyle(
                  color: Colors.grey[600],
                  fontSize: 11,
                ),
              ),
            ],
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