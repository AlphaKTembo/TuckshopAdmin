class Product {
  final String id;
  final String shopId;
  final String name;
  final String? description;
  final String? barcode;
  final String? category;
  final double? costPrice;
  final double sellingPrice;
  final int stockQuantity;
  final int lowStockThreshold;
  final bool isActive;
  final DateTime createdAt;
  final DateTime updatedAt;

  Product({
    required this.id,
    required this.shopId,
    required this.name,
    this.description,
    this.barcode,
    this.category,
    this.costPrice,
    required this.sellingPrice,
    required this.stockQuantity,
    required this.lowStockThreshold,
    required this.isActive,
    required this.createdAt,
    required this.updatedAt,
  });

  factory Product.fromJson(Map<String, dynamic> json) {
    return Product(
      id: json['id'],
      shopId: json['shopId'],
      name: json['name'],
      description: json['description'],
      barcode: json['barcode'],
      category: json['category'],
      costPrice: json['costPrice']?.toDouble(),
      sellingPrice: double.parse(json['sellingPrice'].toString()),
      stockQuantity: json['stockQuantity'] ?? 0,
      lowStockThreshold: json['lowStockThreshold'] ?? 10,
      isActive: json['isActive'] ?? true,
      createdAt: DateTime.parse(json['createdAt']),
      updatedAt: DateTime.parse(json['updatedAt']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'shopId': shopId,
      'name': name,
      'description': description,
      'barcode': barcode,
      'category': category,
      'costPrice': costPrice,
      'sellingPrice': sellingPrice,
      'stockQuantity': stockQuantity,
      'lowStockThreshold': lowStockThreshold,
      'isActive': isActive,
      'createdAt': createdAt.toIso8601String(),
      'updatedAt': updatedAt.toIso8601String(),
    };
  }

  bool get isLowStock => stockQuantity <= lowStockThreshold;

  double? get profit => costPrice != null ? sellingPrice - costPrice! : null;
  double? get profitMargin => costPrice != null ? ((sellingPrice - costPrice!) / sellingPrice) * 100 : null;
}

class CreateProductRequest {
  final String name;
  final String? description;
  final String? barcode;
  final String? category;
  final double? costPrice;
  final double sellingPrice;
  final int stockQuantity;
  final int lowStockThreshold;

  CreateProductRequest({
    required this.name,
    this.description,
    this.barcode,
    this.category,
    this.costPrice,
    required this.sellingPrice,
    required this.stockQuantity,
    this.lowStockThreshold = 10,
  });

  Map<String, dynamic> toJson() {
    return {
      'name': name,
      'description': description,
      'barcode': barcode,
      'category': category,
      'costPrice': costPrice,
      'sellingPrice': sellingPrice,
      'stockQuantity': stockQuantity,
      'lowStockThreshold': lowStockThreshold,
    };
  }
}