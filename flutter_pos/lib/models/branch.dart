class Branch {
  final String id;
  final String name;
  final String? description;
  final String address;
  final String city;
  final String country;
  final String? phone;
  final double monthlyTarget;
  final String status; // 'active', 'inactive', 'suspended'
  final String shopId;
  final String? managerId;
  final DateTime createdAt;
  final DateTime updatedAt;

  Branch({
    required this.id,
    required this.name,
    this.description,
    required this.address,
    required this.city,
    required this.country,
    this.phone,
    required this.monthlyTarget,
    required this.status,
    required this.shopId,
    this.managerId,
    required this.createdAt,
    required this.updatedAt,
  });

  factory Branch.fromJson(Map<String, dynamic> json) {
    return Branch(
      id: json['id'],
      name: json['name'],
      description: json['description'],
      address: json['address'],
      city: json['city'],
      country: json['country'],
      phone: json['phone'],
      monthlyTarget: (json['monthlyTarget'] ?? 0).toDouble(),
      status: json['status'] ?? 'active',
      shopId: json['shopId'],
      managerId: json['managerId'],
      createdAt: DateTime.parse(json['createdAt']),
      updatedAt: DateTime.parse(json['updatedAt']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'description': description,
      'address': address,
      'city': city,
      'country': country,
      'phone': phone,
      'monthlyTarget': monthlyTarget,
      'status': status,
      'shopId': shopId,
      'managerId': managerId,
      'createdAt': createdAt.toIso8601String(),
      'updatedAt': updatedAt.toIso8601String(),
    };
  }

  String get fullAddress => '$address, $city, $country';
  
  bool get isActive => status == 'active';
}

class BranchCredentials {
  final String username;
  final String password;
  final String message;

  BranchCredentials({
    required this.username,
    required this.password,
    required this.message,
  });

  factory BranchCredentials.fromJson(Map<String, dynamic> json) {
    return BranchCredentials(
      username: json['username'],
      password: json['password'],
      message: json['message'],
    );
  }
}