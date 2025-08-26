import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'offline_sync_service.dart';
import 'api_service.dart';

class OfflineCartService extends ChangeNotifier {
  static const String _cartKey = 'offline_cart';
  static const String _customerKey = 'cart_customer';

  final SharedPreferences _prefs;
  final OfflineSyncService _syncService;
  final ApiService _apiService;

  List<CartItem> _items = [];
  Map<String, dynamic>? _customer;
  bool _isLoading = false;

  OfflineCartService(this._prefs, this._syncService, this._apiService) {
    _loadCartFromStorage();
  }

  List<CartItem> get items => _items;
  Map<String, dynamic>? get customer => _customer;
  bool get isLoading => _isLoading;
  bool get isEmpty => _items.isEmpty;
  int get itemCount => _items.fold(0, (sum, item) => sum + item.quantity);
  double get totalAmount => _items.fold(0.0, (sum, item) => sum + item.totalPrice);

  // Add item to cart
  Future<void> addItem({
    required String productId,
    required String name,
    required double price,
    required int quantity,
    String? category,
    String? description,
  }) async {
    final existingIndex = _items.indexWhere((item) => item.productId == productId);
    
    if (existingIndex >= 0) {
      _items[existingIndex] = _items[existingIndex].copyWith(
        quantity: _items[existingIndex].quantity + quantity,
      );
    } else {
      _items.add(CartItem(
        id: DateTime.now().millisecondsSinceEpoch.toString(),
        productId: productId,
        name: name,
        price: price,
        quantity: quantity,
        category: category,
        description: description,
      ));
    }
    
    await _saveCartToStorage();
    notifyListeners();
  }

  // Update item quantity
  Future<void> updateQuantity(String itemId, int quantity) async {
    if (quantity <= 0) {
      await removeItem(itemId);
      return;
    }

    final index = _items.indexWhere((item) => item.id == itemId);
    if (index >= 0) {
      _items[index] = _items[index].copyWith(quantity: quantity);
      await _saveCartToStorage();
      notifyListeners();
    }
  }

  // Remove item from cart
  Future<void> removeItem(String itemId) async {
    _items.removeWhere((item) => item.id == itemId);
    await _saveCartToStorage();
    notifyListeners();
  }

  // Clear cart
  Future<void> clearCart() async {
    _items.clear();
    _customer = null;
    await _prefs.remove(_cartKey);
    await _prefs.remove(_customerKey);
    notifyListeners();
  }

  // Set customer for transaction
  Future<void> setCustomer(Map<String, dynamic>? customer) async {
    _customer = customer;
    if (customer != null) {
      await _prefs.setString(_customerKey, json.encode(customer));
    } else {
      await _prefs.remove(_customerKey);
    }
    notifyListeners();
  }

  // Submit transaction (works offline)
  Future<TransactionResult> submitTransaction({
    required String paymentMethod,
    double? customerPayment,
    String? notes,
    String? branchId,
  }) async {
    if (_items.isEmpty) {
      return TransactionResult(
        success: false,
        message: 'Cart is empty',
      );
    }

    _isLoading = true;
    notifyListeners();

    try {
      final transactionData = {
        'items': _items.map((item) => item.toJson()).toList(),
        'customer': _customer,
        'paymentMethod': paymentMethod,
        'customerPayment': customerPayment,
        'totalAmount': totalAmount,
        'notes': notes,
        'branchId': branchId,
        'type': 'sale',
        'status': 'completed',
        'createdAt': DateTime.now().toIso8601String(),
        'offlineId': DateTime.now().millisecondsSinceEpoch.toString(),
      };

      // Try to submit online first
      if (await _syncService.isOnline()) {
        try {
          final response = await _apiService.post('/api/transactions', transactionData);
          if (response.isSuccess) {
            await clearCart();
            _isLoading = false;
            notifyListeners();
            return TransactionResult(
              success: true,
              message: 'Transaction completed successfully',
              transactionId: response.data['id'],
              isOffline: false,
            );
          }
        } catch (e) {
          // If online submission fails, fall back to offline
        }
      }

      // Store for offline sync
      await _syncService.queueForSync('transaction', 'create', transactionData);
      
      // Clear cart
      await clearCart();
      
      _isLoading = false;
      notifyListeners();
      
      return TransactionResult(
        success: true,
        message: 'Transaction saved offline. Will sync when online.',
        transactionId: transactionData['offlineId'],
        isOffline: true,
      );
    } catch (e) {
      _isLoading = false;
      notifyListeners();
      return TransactionResult(
        success: false,
        message: 'Transaction failed: $e',
      );
    }
  }

  // Load cart from storage
  Future<void> _loadCartFromStorage() async {
    try {
      final cartData = _prefs.getString(_cartKey);
      if (cartData != null) {
        final List<dynamic> itemsJson = json.decode(cartData);
        _items = itemsJson.map((item) => CartItem.fromJson(item)).toList();
      }

      final customerData = _prefs.getString(_customerKey);
      if (customerData != null) {
        _customer = json.decode(customerData);
      }
    } catch (e) {
      // If loading fails, start with empty cart
      _items = [];
      _customer = null;
    }
  }

  // Save cart to storage
  Future<void> _saveCartToStorage() async {
    try {
      final itemsJson = _items.map((item) => item.toJson()).toList();
      await _prefs.setString(_cartKey, json.encode(itemsJson));
    } catch (e) {
      // Handle save error
    }
  }

  // Get offline transactions count
  Future<int> getOfflineTransactionsCount() async {
    final pendingTransactions = await _syncService.getPendingItems('transaction');
    return pendingTransactions.length;
  }

  // Manual sync trigger
  Future<bool> syncOfflineData() async {
    final result = await _syncService.syncAll();
    return result.success;
  }
}

class CartItem {
  final String id;
  final String productId;
  final String name;
  final double price;
  final int quantity;
  final String? category;
  final String? description;

  CartItem({
    required this.id,
    required this.productId,
    required this.name,
    required this.price,
    required this.quantity,
    this.category,
    this.description,
  });

  double get totalPrice => price * quantity;

  CartItem copyWith({
    String? id,
    String? productId,
    String? name,
    double? price,
    int? quantity,
    String? category,
    String? description,
  }) {
    return CartItem(
      id: id ?? this.id,
      productId: productId ?? this.productId,
      name: name ?? this.name,
      price: price ?? this.price,
      quantity: quantity ?? this.quantity,
      category: category ?? this.category,
      description: description ?? this.description,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'productId': productId,
      'name': name,
      'price': price,
      'quantity': quantity,
      'category': category,
      'description': description,
    };
  }

  factory CartItem.fromJson(Map<String, dynamic> json) {
    return CartItem(
      id: json['id'],
      productId: json['productId'],
      name: json['name'],
      price: json['price'].toDouble(),
      quantity: json['quantity'],
      category: json['category'],
      description: json['description'],
    );
  }
}

class TransactionResult {
  final bool success;
  final String message;
  final String? transactionId;
  final bool isOffline;

  TransactionResult({
    required this.success,
    required this.message,
    this.transactionId,
    this.isOffline = false,
  });
}