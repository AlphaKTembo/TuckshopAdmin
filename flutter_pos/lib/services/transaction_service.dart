import 'package:flutter/material.dart';
import '../models/transaction.dart';
import '../models/product.dart';
import 'api_service.dart';

class CartItem {
  final Product product;
  int quantity;

  CartItem({required this.product, this.quantity = 1});

  double get totalPrice => product.sellingPrice * quantity;
}

class TransactionService extends ChangeNotifier {
  final ApiService _apiService;
  List<Transaction> _transactions = [];
  List<CartItem> _cartItems = [];
  bool _isLoading = false;
  String? _error;

  TransactionService(this._apiService);

  List<Transaction> get transactions => _transactions;
  List<CartItem> get cartItems => _cartItems;
  bool get isLoading => _isLoading;
  String? get error => _error;

  double get cartTotal => _cartItems.fold(0, (sum, item) => sum + item.totalPrice);
  int get cartItemCount => _cartItems.fold(0, (sum, item) => sum + item.quantity);

  Future<void> loadTransactions() async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    final response = await _apiService.get('/api/shop/transactions');
    
    if (response.isSuccess) {
      _transactions = (response.data['transactions'] as List)
          .map((json) => Transaction.fromJson(json))
          .toList();
    } else {
      _error = response.error;
    }

    _isLoading = false;
    notifyListeners();
  }

  void addToCart(Product product, {int quantity = 1}) {
    final existingIndex = _cartItems.indexWhere((item) => item.product.id == product.id);
    
    if (existingIndex >= 0) {
      _cartItems[existingIndex].quantity += quantity;
    } else {
      _cartItems.add(CartItem(product: product, quantity: quantity));
    }
    
    notifyListeners();
  }

  void removeFromCart(String productId) {
    _cartItems.removeWhere((item) => item.product.id == productId);
    notifyListeners();
  }

  void updateCartItemQuantity(String productId, int quantity) {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }

    final index = _cartItems.indexWhere((item) => item.product.id == productId);
    if (index >= 0) {
      _cartItems[index].quantity = quantity;
      notifyListeners();
    }
  }

  void clearCart() {
    _cartItems.clear();
    notifyListeners();
  }

  Future<bool> processTransaction({
    required PaymentMethod paymentMethod,
    String? customerId,
    String? description,
  }) async {
    if (_cartItems.isEmpty) return false;

    _isLoading = true;
    notifyListeners();

    final request = CreateTransactionRequest(
      type: TransactionType.sale,
      amount: cartTotal,
      paymentMethod: paymentMethod,
      description: description,
      customerId: customerId,
      items: _cartItems.map((cartItem) => CreateTransactionItem(
        productId: cartItem.product.id,
        quantity: cartItem.quantity,
        unitPrice: cartItem.product.sellingPrice,
      )).toList(),
    );

    final response = await _apiService.post('/api/shop/transactions', request.toJson());
    
    if (response.isSuccess) {
      clearCart();
      await loadTransactions(); // Reload transactions
      _isLoading = false;
      notifyListeners();
      return true;
    } else {
      _error = response.error;
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  // Analytics methods
  List<Transaction> getTransactionsByDateRange(DateTime start, DateTime end) {
    return _transactions.where((transaction) {
      return transaction.createdAt.isAfter(start) && 
             transaction.createdAt.isBefore(end.add(const Duration(days: 1)));
    }).toList();
  }

  double getTotalSales({DateTime? start, DateTime? end}) {
    var filteredTransactions = _transactions;
    
    if (start != null && end != null) {
      filteredTransactions = getTransactionsByDateRange(start, end);
    }

    return filteredTransactions
        .where((t) => t.type == TransactionType.sale && t.status == TransactionStatus.completed)
        .fold(0, (sum, t) => sum + t.amount);
  }

  double getTodaysSales() {
    final today = DateTime.now();
    final startOfDay = DateTime(today.year, today.month, today.day);
    return getTotalSales(start: startOfDay, end: today);
  }

  int getTotalTransactions({DateTime? start, DateTime? end}) {
    var filteredTransactions = _transactions;
    
    if (start != null && end != null) {
      filteredTransactions = getTransactionsByDateRange(start, end);
    }

    return filteredTransactions
        .where((t) => t.status == TransactionStatus.completed)
        .length;
  }

  void clearError() {
    _error = null;
    notifyListeners();
  }
}