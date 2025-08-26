import 'package:flutter/material.dart';
import '../models/product.dart';
import 'api_service.dart';

class ProductService extends ChangeNotifier {
  final ApiService _apiService;
  List<Product> _products = [];
  bool _isLoading = false;
  String? _error;

  ProductService(this._apiService);

  List<Product> get products => _products;
  bool get isLoading => _isLoading;
  String? get error => _error;

  List<Product> get lowStockProducts => 
      _products.where((product) => product.isLowStock).toList();

  Future<void> loadProducts() async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    final response = await _apiService.get('/api/shop/products');
    
    if (response.isSuccess) {
      _products = (response.data as List)
          .map((json) => Product.fromJson(json))
          .toList();
    } else {
      _error = response.error;
    }

    _isLoading = false;
    notifyListeners();
  }

  Future<bool> createProduct(CreateProductRequest request) async {
    final response = await _apiService.post('/api/shop/products', request.toJson());
    
    if (response.isSuccess) {
      await loadProducts(); // Reload products
      return true;
    } else {
      _error = response.error;
      notifyListeners();
      return false;
    }
  }

  Future<bool> updateProduct(String productId, CreateProductRequest request) async {
    final response = await _apiService.put('/api/shop/products/$productId', request.toJson());
    
    if (response.isSuccess) {
      await loadProducts(); // Reload products
      return true;
    } else {
      _error = response.error;
      notifyListeners();
      return false;
    }
  }

  Future<bool> deleteProduct(String productId) async {
    final response = await _apiService.delete('/api/shop/products/$productId');
    
    if (response.isSuccess) {
      await loadProducts(); // Reload products
      return true;
    } else {
      _error = response.error;
      notifyListeners();
      return false;
    }
  }

  List<Product> searchProducts(String query) {
    if (query.isEmpty) return _products;
    
    return _products.where((product) {
      return product.name.toLowerCase().contains(query.toLowerCase()) ||
             (product.barcode?.contains(query) ?? false) ||
             (product.category?.toLowerCase().contains(query.toLowerCase()) ?? false);
    }).toList();
  }

  Product? getProductById(String id) {
    try {
      return _products.firstWhere((product) => product.id == id);
    } catch (e) {
      return null;
    }
  }

  Product? getProductByBarcode(String barcode) {
    try {
      return _products.firstWhere((product) => product.barcode == barcode);
    } catch (e) {
      return null;
    }
  }

  Map<String, List<Product>> get productsByCategory {
    final Map<String, List<Product>> categorized = {};
    
    for (final product in _products) {
      final category = product.category ?? 'Uncategorized';
      categorized.putIfAbsent(category, () => []).add(product);
    }
    
    return categorized;
  }

  void clearError() {
    _error = null;
    notifyListeners();
  }
}