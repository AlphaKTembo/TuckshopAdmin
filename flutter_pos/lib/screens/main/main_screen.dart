import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../services/auth_service.dart';
import '../../services/product_service.dart';
import '../../services/transaction_service.dart';
import '../pos/pos_screen.dart';
import '../products/products_screen.dart';
import '../analytics/analytics_screen.dart';
import '../transactions/transactions_screen.dart';
import '../loans/loans_screen.dart';
import '../../services/auth_service.dart';
import '../branches/branches_screen.dart';
import '../profile/profile_screen.dart';

class MainScreen extends StatefulWidget {
  const MainScreen({Key? key}) : super(key: key);

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  int _currentIndex = 0;

  final List<Widget> _screens = [
    const POSScreen(),
    const ProductsScreen(),
    const TransactionsScreen(),
    const AnalyticsScreen(),
    const LoansScreen(),
    const BranchesScreen(),
    const ProfileScreen(),
  ];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    final productService = context.read<ProductService>();
    final transactionService = context.read<TransactionService>();
    
    await Future.wait([
      productService.loadProducts(),
      transactionService.loadTransactions(),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final authService = context.watch<AuthService>();
    final user = authService.user;
    final isAdmin = user?.role == 'admin';
    
    // Build screens list based on user role
    final List<Widget> availableScreens = [
      const POSScreen(),
      const ProductsScreen(),
      const TransactionsScreen(),
      const AnalyticsScreen(),
      if (isAdmin) const LoansScreen(), // Only show loans to admin
      const BranchesScreen(),
      const ProfileScreen(),
    ];

    // Build navigation items based on user role
    final List<BottomNavigationBarItem> availableItems = [
      const BottomNavigationBarItem(
        icon: Icon(Icons.point_of_sale),
        label: 'POS',
      ),
      const BottomNavigationBarItem(
        icon: Icon(Icons.inventory),
        label: 'Products',
      ),
      const BottomNavigationBarItem(
        icon: Icon(Icons.receipt),
        label: 'Sales',
      ),
      const BottomNavigationBarItem(
        icon: Icon(Icons.analytics),
        label: 'Analytics',
      ),
      if (isAdmin) const BottomNavigationBarItem(
        icon: Icon(Icons.account_balance),
        label: 'Loans',
      ),
      const BottomNavigationBarItem(
        icon: Icon(Icons.store),
        label: 'Branches',
      ),
      const BottomNavigationBarItem(
        icon: Icon(Icons.person),
        label: 'Profile',
      ),
    ];
    
    return Scaffold(
      body: IndexedStack(
        index: _currentIndex,
        children: availableScreens,
      ),
      bottomNavigationBar: BottomNavigationBar(
        type: BottomNavigationBarType.fixed,
        currentIndex: _currentIndex,
        onTap: (index) {
          setState(() {
            _currentIndex = index;
          });
        },
        items: availableItems,
      ),
      floatingActionButton: _currentIndex == 0 // Only show on POS screen
          ? Consumer<TransactionService>(
              builder: (context, transactionService, _) {
                final itemCount = transactionService.cartItemCount;
                
                if (itemCount == 0) return const SizedBox.shrink();
                
                return FloatingActionButton.extended(
                  onPressed: () {
                    _showCheckoutBottomSheet(context);
                  },
                  icon: const Icon(Icons.shopping_cart),
                  label: Text('Checkout ($itemCount)'),
                );
              },
            )
          : null,
    );
  }

  void _showCheckoutBottomSheet(BuildContext context) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => const CheckoutBottomSheet(),
    );
  }
}

class CheckoutBottomSheet extends StatefulWidget {
  const CheckoutBottomSheet({Key? key}) : super(key: key);

  @override
  State<CheckoutBottomSheet> createState() => _CheckoutBottomSheetState();
}

class _CheckoutBottomSheetState extends State<CheckoutBottomSheet> {
  PaymentMethod _selectedPaymentMethod = PaymentMethod.cash;

  @override
  Widget build(BuildContext context) {
    return Consumer<TransactionService>(
      builder: (context, transactionService, _) {
        return DraggableScrollableSheet(
          initialChildSize: 0.7,
          maxChildSize: 0.9,
          minChildSize: 0.5,
          expand: false,
          builder: (context, scrollController) {
            return Padding(
              padding: const EdgeInsets.all(16.0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Handle bar
                  Center(
                    child: Container(
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(
                        color: Colors.grey[300],
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Title
                  const Text(
                    'Checkout',
                    style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 16),

                  // Cart items
                  Expanded(
                    child: ListView.builder(
                      controller: scrollController,
                      itemCount: transactionService.cartItems.length,
                      itemBuilder: (context, index) {
                        final item = transactionService.cartItems[index];
                        return ListTile(
                          title: Text(item.product.name),
                          subtitle: Text(
                            '${item.quantity} x \$${item.product.sellingPrice.toStringAsFixed(2)}',
                          ),
                          trailing: Text(
                            '\$${item.totalPrice.toStringAsFixed(2)}',
                            style: const TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 16,
                            ),
                          ),
                        );
                      },
                    ),
                  ),

                  const Divider(),

                  // Total
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8.0),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          'Total:',
                          style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                        ),
                        Text(
                          '\$${transactionService.cartTotal.toStringAsFixed(2)}',
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.bold,
                            color: Colors.green,
                          ),
                        ),
                      ],
                    ),
                  ),

                  // Payment method selection
                  const Text(
                    'Payment Method:',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  
                  Wrap(
                    spacing: 8,
                    children: PaymentMethod.values.map((method) {
                      return ChoiceChip(
                        label: Text(_getPaymentMethodLabel(method)),
                        selected: _selectedPaymentMethod == method,
                        onSelected: (selected) {
                          if (selected) {
                            setState(() {
                              _selectedPaymentMethod = method;
                            });
                          }
                        },
                      );
                    }).toList(),
                  ),
                  
                  const SizedBox(height: 16),

                  // Process payment button
                  ElevatedButton(
                    onPressed: transactionService.isLoading
                        ? null
                        : () async {
                            final success = await transactionService.processTransaction(
                              paymentMethod: _selectedPaymentMethod,
                            );
                            
                            if (success && mounted) {
                              Navigator.pop(context);
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text('Transaction completed successfully!'),
                                  backgroundColor: Colors.green,
                                ),
                              );
                            } else if (mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: Text(transactionService.error ?? 'Transaction failed'),
                                  backgroundColor: Colors.red,
                                ),
                              );
                            }
                          },
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 16),
                    ),
                    child: transactionService.isLoading
                        ? const CircularProgressIndicator(color: Colors.white)
                        : const Text(
                            'Process Payment',
                            style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                          ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  String _getPaymentMethodLabel(PaymentMethod method) {
    switch (method) {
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