import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:fl_chart/fl_chart.dart';
import '../../services/transaction_service.dart';
import '../../services/product_service.dart';
import '../../theme/app_theme.dart';

class AnalyticsScreen extends StatefulWidget {
  const AnalyticsScreen({Key? key}) : super(key: key);

  @override
  State<AnalyticsScreen> createState() => _AnalyticsScreenState();
}

class _AnalyticsScreenState extends State<AnalyticsScreen> {
  String _selectedPeriod = 'Today';
  final List<String> _periods = ['Today', 'This Week', 'This Month', 'All Time'];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Business Analytics'),
        actions: [
          PopupMenuButton<String>(
            value: _selectedPeriod,
            onSelected: (value) {
              setState(() {
                _selectedPeriod = value;
              });
            },
            itemBuilder: (context) => _periods
                .map((period) => PopupMenuItem(
                      value: period,
                      child: Text(period),
                    ))
                .toList(),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(_selectedPeriod),
                  const Icon(Icons.arrow_drop_down),
                ],
              ),
            ),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refreshData,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Key Metrics Cards
            _buildMetricsSection(),
            const SizedBox(height: 24),

            // Sales Chart
            _buildSalesChart(),
            const SizedBox(height: 24),

            // Product Performance
            _buildProductPerformance(),
            const SizedBox(height: 24),

            // Inventory Alerts
            _buildInventoryAlerts(),
          ],
        ),
      ),
    );
  }

  Future<void> _refreshData() async {
    final transactionService = context.read<TransactionService>();
    final productService = context.read<ProductService>();
    
    await Future.wait([
      transactionService.loadTransactions(),
      productService.loadProducts(),
    ]);
  }

  Widget _buildMetricsSection() {
    return Consumer<TransactionService>(
      builder: (context, transactionService, _) {
        final todaysSales = transactionService.getTodaysSales();
        final totalTransactions = transactionService.getTotalTransactions();
        final cartTotal = transactionService.cartTotal;

        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Key Metrics',
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: _buildMetricCard(
                    'Today\'s Sales',
                    '\$${todaysSales.toStringAsFixed(2)}',
                    Icons.attach_money,
                    AppTheme.successColor,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _buildMetricCard(
                    'Transactions',
                    totalTransactions.toString(),
                    Icons.receipt,
                    AppTheme.primaryColor,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: _buildMetricCard(
                    'Pending Sale',
                    '\$${cartTotal.toStringAsFixed(2)}',
                    Icons.shopping_cart,
                    AppTheme.warningColor,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Consumer<ProductService>(
                    builder: (context, productService, _) {
                      final lowStockCount = productService.lowStockProducts.length;
                      return _buildMetricCard(
                        'Low Stock Items',
                        lowStockCount.toString(),
                        Icons.warning,
                        lowStockCount > 0 ? AppTheme.errorColor : AppTheme.successColor,
                      );
                    },
                  ),
                ),
              ],
            ),
          ],
        );
      },
    );
  }

  Widget _buildMetricCard(String title, String value, IconData icon, Color color) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon, color: color, size: 20),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    title,
                    style: const TextStyle(
                      fontSize: 12,
                      color: Colors.grey,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              value,
              style: TextStyle(
                fontSize: 24,
                fontWeight: FontWeight.bold,
                color: color,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSalesChart() {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Sales Trend',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            SizedBox(
              height: 200,
              child: Consumer<TransactionService>(
                builder: (context, transactionService, _) {
                  final salesData = _generateSalesData(transactionService);
                  
                  if (salesData.isEmpty) {
                    return const Center(
                      child: Text(
                        'No sales data available',
                        style: TextStyle(color: Colors.grey),
                      ),
                    );
                  }

                  return LineChart(
                    LineChartData(
                      gridData: const FlGridData(show: true),
                      titlesData: FlTitlesData(
                        leftTitles: AxisTitles(
                          sideTitles: SideTitles(
                            showTitles: true,
                            reservedSize: 40,
                            getTitlesWidget: (value, meta) {
                              return Text(
                                '\$${value.toInt()}',
                                style: const TextStyle(fontSize: 10),
                              );
                            },
                          ),
                        ),
                        bottomTitles: AxisTitles(
                          sideTitles: SideTitles(
                            showTitles: true,
                            getTitlesWidget: (value, meta) {
                              if (value.toInt() < salesData.length) {
                                return Text(
                                  '${value.toInt() + 1}',
                                  style: const TextStyle(fontSize: 10),
                                );
                              }
                              return const Text('');
                            },
                          ),
                        ),
                        topTitles: const AxisTitles(
                          sideTitles: SideTitles(showTitles: false),
                        ),
                        rightTitles: const AxisTitles(
                          sideTitles: SideTitles(showTitles: false),
                        ),
                      ),
                      borderData: FlBorderData(show: true),
                      lineBarsData: [
                        LineChartBarData(
                          spots: salesData,
                          isCurved: true,
                          color: AppTheme.primaryColor,
                          barWidth: 3,
                          dotData: const FlDotData(show: true),
                          belowBarData: BarAreaData(
                            show: true,
                            color: AppTheme.primaryColor.withOpacity(0.1),
                          ),
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<FlSpot> _generateSalesData(TransactionService transactionService) {
    // Generate mock sales data for demonstration
    // In a real app, this would use actual transaction data
    final now = DateTime.now();
    final salesData = <FlSpot>[];

    for (int i = 0; i < 7; i++) {
      final date = now.subtract(Duration(days: 6 - i));
      final sales = transactionService.getTotalSales(
        start: DateTime(date.year, date.month, date.day),
        end: DateTime(date.year, date.month, date.day, 23, 59, 59),
      );
      salesData.add(FlSpot(i.toDouble(), sales));
    }

    return salesData;
  }

  Widget _buildProductPerformance() {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Top Products',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            Consumer<ProductService>(
              builder: (context, productService, _) {
                final products = productService.products.take(5).toList();

                if (products.isEmpty) {
                  return const Center(
                    child: Text(
                      'No products available',
                      style: TextStyle(color: Colors.grey),
                    ),
                  );
                }

                return Column(
                  children: products.map((product) {
                    return ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: CircleAvatar(
                        backgroundColor: AppTheme.primaryColor.withOpacity(0.1),
                        child: Icon(Icons.inventory, color: AppTheme.primaryColor),
                      ),
                      title: Text(product.name),
                      subtitle: Text('Stock: ${product.stockQuantity}'),
                      trailing: Text(
                        '\$${product.sellingPrice.toStringAsFixed(2)}',
                        style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          color: AppTheme.primaryColor,
                        ),
                      ),
                    );
                  }).toList(),
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInventoryAlerts() {
    return Consumer<ProductService>(
      builder: (context, productService, _) {
        final lowStockProducts = productService.lowStockProducts;

        if (lowStockProducts.isEmpty) {
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  Icon(
                    Icons.check_circle,
                    size: 48,
                    color: AppTheme.successColor,
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'All products are well stocked!',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                      color: AppTheme.successColor,
                    ),
                  ),
                ],
              ),
            ),
          );
        }

        return Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(Icons.warning, color: AppTheme.errorColor),
                    const SizedBox(width: 8),
                    const Text(
                      'Low Stock Alerts',
                      style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                ...lowStockProducts.map((product) {
                  return ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: CircleAvatar(
                      backgroundColor: AppTheme.errorColor.withOpacity(0.1),
                      child: Icon(Icons.inventory, color: AppTheme.errorColor),
                    ),
                    title: Text(product.name),
                    subtitle: Text('Only ${product.stockQuantity} left'),
                    trailing: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: AppTheme.errorColor.withOpacity(0.1),
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: Text(
                        'LOW',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.errorColor,
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ],
            ),
          ),
        );
      },
    );
  }
}