enum TransactionType { sale, airtime, data, mobileMoney }
enum TransactionStatus { pending, completed, failed, refunded }
enum PaymentMethod { cash, card, mobileMoney, credit }

class Transaction {
  final String id;
  final String shopId;
  final TransactionType type;
  final TransactionStatus status;
  final double amount;
  final PaymentMethod paymentMethod;
  final String? description;
  final String? customerId;
  final double? commission;
  final String? reference;
  final List<TransactionItem> items;
  final DateTime createdAt;
  final DateTime? completedAt;

  Transaction({
    required this.id,
    required this.shopId,
    required this.type,
    required this.status,
    required this.amount,
    required this.paymentMethod,
    this.description,
    this.customerId,
    this.commission,
    this.reference,
    required this.items,
    required this.createdAt,
    this.completedAt,
  });

  factory Transaction.fromJson(Map<String, dynamic> json) {
    return Transaction(
      id: json['id'],
      shopId: json['shopId'],
      type: TransactionType.values.firstWhere(
        (e) => e.toString().split('.').last == json['type'],
      ),
      status: TransactionStatus.values.firstWhere(
        (e) => e.toString().split('.').last == json['status'],
      ),
      amount: double.parse(json['amount'].toString()),
      paymentMethod: PaymentMethod.values.firstWhere(
        (e) => e.toString().split('.').last == json['paymentMethod'],
      ),
      description: json['description'],
      customerId: json['customerId'],
      commission: json['commission']?.toDouble(),
      reference: json['reference'],
      items: (json['items'] as List<dynamic>?)
          ?.map((item) => TransactionItem.fromJson(item))
          .toList() ?? [],
      createdAt: DateTime.parse(json['createdAt']),
      completedAt: json['completedAt'] != null 
          ? DateTime.parse(json['completedAt']) 
          : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'shopId': shopId,
      'type': type.toString().split('.').last,
      'status': status.toString().split('.').last,
      'amount': amount,
      'paymentMethod': paymentMethod.toString().split('.').last,
      'description': description,
      'customerId': customerId,
      'commission': commission,
      'reference': reference,
      'items': items.map((item) => item.toJson()).toList(),
      'createdAt': createdAt.toIso8601String(),
      'completedAt': completedAt?.toIso8601String(),
    };
  }
}

class TransactionItem {
  final String productId;
  final String productName;
  final int quantity;
  final double unitPrice;
  final double totalPrice;

  TransactionItem({
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.unitPrice,
    required this.totalPrice,
  });

  factory TransactionItem.fromJson(Map<String, dynamic> json) {
    return TransactionItem(
      productId: json['productId'],
      productName: json['productName'],
      quantity: json['quantity'],
      unitPrice: double.parse(json['unitPrice'].toString()),
      totalPrice: double.parse(json['totalPrice'].toString()),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'productId': productId,
      'productName': productName,
      'quantity': quantity,
      'unitPrice': unitPrice,
      'totalPrice': totalPrice,
    };
  }
}

class CreateTransactionRequest {
  final TransactionType type;
  final double amount;
  final PaymentMethod paymentMethod;
  final String? description;
  final String? customerId;
  final List<CreateTransactionItem> items;

  CreateTransactionRequest({
    required this.type,
    required this.amount,
    required this.paymentMethod,
    this.description,
    this.customerId,
    required this.items,
  });

  Map<String, dynamic> toJson() {
    return {
      'type': type.toString().split('.').last,
      'amount': amount,
      'paymentMethod': paymentMethod.toString().split('.').last,
      'description': description,
      'customerId': customerId,
      'items': items.map((item) => item.toJson()).toList(),
    };
  }
}

class CreateTransactionItem {
  final String productId;
  final int quantity;
  final double unitPrice;

  CreateTransactionItem({
    required this.productId,
    required this.quantity,
    required this.unitPrice,
  });

  Map<String, dynamic> toJson() {
    return {
      'productId': productId,
      'quantity': quantity,
      'unitPrice': unitPrice,
    };
  }
}